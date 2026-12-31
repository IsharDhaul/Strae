import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';

import type { Place } from '../../places/clean.ts';
import { MAX_PLACES } from '../config.ts';
import { LimitReached, printable, ServiceError, ShortsError } from './errors.ts';
import { fileExists, readJson, saveJson, withLock } from './files.ts';
import { choosePlaces, readCheckedPlaces, readPlaces, type SavedPlaces } from './places.ts';
import { Tries } from './retry.ts';
import { readCap } from './settings.ts';
import { Spending } from './spending.ts';

const saved = readJson<SavedPlaces>(join(import.meta.dirname, '../fixtures/places.json'));
const newFolder = () => mkdtempSync(join(tmpdir(), 'shorts-'));
const costs = (usd: number) => async () => ({ answer: 'ok', usd });

function place(name: string, more: Partial<Place> = {}): Place {
  return { ...saved.places[0], overtureId: name, name, ...more };
}

test('a call that could pass the cap is never made', async () => {
  const spending = new Spending(join(newFolder(), 'spend.json'), 0.1);
  await spending.pay('first', 0.09, costs(0.05));
  let wasCalled = false;
  const second = spending.pay('second', 0.06, async () => {
    wasCalled = true;
    return { answer: 'ok', usd: 0.01 };
  });
  await assert.rejects(second, /spending cap/);
  assert.equal(wasCalled, false);
  assert.equal(spending.total, 0.05);
});

test('money spent before a run stopped still counts when it resumes', async () => {
  const file = join(newFolder(), 'spend.json');
  await new Spending(file, 1).pay('first', 0.5, costs(0.4));
  const lost = new Spending(file, 1).pay('second', 0.5, () => Promise.reject(new ServiceError('Claude', undefined)));
  await assert.rejects(lost);
  // The answer was lost on the way, so its highest cost stays.
  assert.equal(new Spending(file, 1).total, 0.9);
});

test('a call the service refused costs nothing', async () => {
  const file = join(newFolder(), 'spend.json');
  await assert.rejects(new Spending(file, 1).pay('call', 0.5, () => Promise.reject(new ServiceError('Claude', 429))));
  assert.equal(new Spending(file, 1).total, 0);
  await assert.rejects(new Spending(file, 1).pay('call', 0.5, () => Promise.reject(new ServiceError('Claude', 529))));
  await assert.rejects(new Spending(file, 1).pay('call', 0.5, () => Promise.reject(new LimitReached('Full'))));
  assert.equal(new Spending(file, 1).total, 0);
});

test('the cap has to be a number above 0', () => {
  assert.equal(readCap({ SHORTS_MAX_USD_PER_SHORT: '0.50' }), 0.5);
  for (const value of [undefined, '', ' ', '0', '-1', 'fifty cents', 'Infinity']) {
    assert.throws(() => readCap({ SHORTS_MAX_USD_PER_SHORT: value }), /SHORTS_MAX_USD_PER_SHORT/);
  }
});

test('a busy service is tried three times, and a refusal once', async () => {
  for (const [status, expected] of [[529, 3], [undefined, 3], [401, 1]] as const) {
    let calls = 0;
    const call = new Tries(() => {}, 0).call(() => {
      calls += 1;
      return Promise.reject(new ServiceError('Claude', status));
    });
    await assert.rejects(call);
    assert.equal(calls, expected);
  }
});

test('a key is never printed, not even inside an unexpected error', () => {
  const env = { PIXABAY_API_KEY: 'very-secret', TOPIC: 'bridge' };
  const text = printable(new Error('failed: https://example.com/?key=very-secret for bridge'), env);
  assert.ok(!text.includes('very-secret'));
  assert.match(text, /\[hidden\] for bridge/);
  assert.equal(printable(new ShortsError('No topic'), env), 'No topic');
});

test('places that fit the topic come first, then landmarks, and nothing else', () => {
  const names = choosePlaces(saved, 'Brooklyn Bridge at sunrise', 'New York').map(({ name }) => name);
  assert.deepEqual(names, ['Brooklyn Bridge', 'Castelo de São Jorge']);
});

test('a sight listed twice is sent once, as its most trusted copy, and a business never is', () => {
  const places = [
    place('Old Bridge', { overtureId: 'wrong-spot', confidence: 0.8 }),
    place('Old Bridge', { overtureId: 'right-spot', confidence: 0.9 }),
    place('Old Bridge', { overtureId: 'restaurant', confidence: 1, kind: 'food' }),
    place('Glide at Old Bridge Park Rink'),
  ];
  const chosen = choosePlaces({ ...saved, area: { ...saved.area, landmarks: [] }, places }, 'the old bridge', 'Lisbon');
  assert.deepEqual(chosen, [{ id: 'right-spot', name: 'Old Bridge' }]);
});

test('Claude never gets more than a short list, and landmarks always fit in it', () => {
  const places = Array.from({ length: 40 }, (_, i) => place(`Old Bridge n${i}`));
  const foreign = { ...saved.places[0], name: 'Old Bridge สะพาน', overtureId: 'foreign' };
  const chosen = choosePlaces({ ...saved, places: [...places, saved.places[0], foreign] }, 'old bridge', 'Lisbon');
  assert.ok(!chosen.some(({ id }) => id === 'foreign'));
  assert.equal(chosen.length, MAX_PLACES);
  assert.equal(chosen.at(-1)?.name, 'Castelo de São Jorge');
});

test("the city's own name does not make a place fit the topic", () => {
  const places = ['New York', 'Atlas New York', 'New York Public Library'].map((name) => place(name));
  const names = (topic: string) => choosePlaces({ ...saved, places }, topic, 'New York').map(({ name }) => name);
  assert.deepEqual(names('New York skyline at night'), []);
  assert.deepEqual(names('New York public library'), ['New York Public Library']);
});

test('saved places are found by city or by area ID, and never outside their folder', () => {
  const folder = newFolder();
  saveJson(join(folder, 'sample-lisbon.json'), saved);
  assert.equal(readPlaces(folder, 'lisbon', null).area.id, 'sample-lisbon');
  assert.equal(readPlaces(folder, 'Another name', 'sample-lisbon').area.id, 'sample-lisbon');
  assert.throws(() => readPlaces(folder, 'Another name', null), /npm run places/);
  for (const areaId of ['missing', '../sample-lisbon']) assert.throws(() => readPlaces(folder, 'Lisbon', areaId), /npm run places/);
});

test('a short picks from the checked places, and only from ones as new as the imported ones', () => {
  const folder = newFolder();
  const howTo = (name: RegExp) => (error: Error) => error instanceof ShortsError && name.test(error.message);
  assert.throws(() => readCheckedPlaces(folder, 'Lisbon', null), howTo(/npm run places/));
  saveJson(join(folder, 'sample-lisbon.json'), saved);
  assert.throws(() => readCheckedPlaces(folder, 'Lisbon', null), howTo(/not checked yet.*npm run sights/));

  mkdirSync(join(folder, 'checked'));
  const checked = { ...saved, places: saved.places.slice(1) };
  saveJson(join(folder, 'checked', 'sample-lisbon.json'), checked);
  assert.deepEqual(readCheckedPlaces(folder, 'lisbon', null).places, checked.places);
  assert.deepEqual(readCheckedPlaces(folder, 'Another name', 'sample-lisbon').places, checked.places);

  saveJson(join(folder, 'sample-lisbon.json'), { ...saved, release: 'a-newer-release' });
  assert.throws(() => readCheckedPlaces(folder, 'Lisbon', null), howTo(/older "npm run places".*npm run sights/));
});

test('two runs can save the same file at the same time', async () => {
  const folder = newFolder();
  const file = join(folder, 'shared.json');
  const code = `const { saveJson } = await import(${JSON.stringify(new URL('./files.ts', import.meta.url).href)});
    for (let i = 0; i < 2000; i += 1) saveJson(process.argv[1], [i]);`;
  const save = () => promisify(execFile)(process.execPath, ['--input-type=module', '-e', code, file]);
  await Promise.all([save(), save()]);
  assert.deepEqual(readJson(file), [1999]);
  assert.deepEqual(readdirSync(folder), ['shared.json']);
});

test('a lock is given back after an error, and one left behind says what to do', async () => {
  const file = join(newFolder(), 'shared.json');
  await assert.rejects(withLock(file, () => { throw new Error('broken'); }), /broken/);
  assert.equal(await withLock(file, () => 'ok'), 'ok');

  writeFileSync(`${file}.lock`, '');
  await assert.rejects(withLock(file, () => 'never', 50), (error: Error) => error instanceof ShortsError && error.message.includes(`${file}.lock`));
  // It may belong to another run, so it is never taken away.
  assert.ok(fileExists(`${file}.lock`));
});
