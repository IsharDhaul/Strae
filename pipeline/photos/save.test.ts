import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';

import { findByName } from '../../src/lib/cities/names.ts';
import { saveJson } from '../shorts/lib/files.ts';
import { savePhoto } from './save.ts';

const KEY = 'fake-secret-key';
const match = findByName('Lisbon')[0];
const lisbon = match.kind === 'city' ? match.city : assert.fail('Lisbon is missing');
type Row = Record<string, unknown>;
const noPhoto = { photo_url: null, photo_credit: null, photo_source: null };
const sight = (id: string, name: string, change: Row = {}): Row => ({ id, name, latitude: lisbon.latitude, longitude: lisbon.longitude, ...noPhoto, ...change });

/** A stand-in for Supabase that holds one city and a few sights. */
async function setUp(t: TestContext, { sights = [sight('a', 'Torre de Belém (Belém Tower)'), sight('b', 'Belém Park')], landmark = 'Belem tower' as string | null, uploadStatus = 200 } = {}) {
  const tables: Record<string, Row[]> = { cities: [{ id: lisbon.id, name: 'Lisbon', ...noPhoto }], places: sights };
  const calls: { method: string; url: URL; body: string; headers: NodeJS.Dict<string | string[]> }[] = [];
  const server = createServer(async (request, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    const body = Buffer.concat(chunks).toString();
    const url = new URL(request.url!, 'http://localhost');
    calls.push({ method: request.method!, url, body, headers: request.headers });
    response.setHeader('content-type', 'application/json');
    if (url.pathname.startsWith('/storage/')) {
      response.statusCode = uploadStatus;
      return response.end('{}');
    }
    const id = url.searchParams.get('id')?.replace('eq.', '');
    const rows = tables[url.pathname.split('/').at(-1)!].filter((row) => id === undefined || String(row.id) === id);
    if (request.method === 'PATCH') for (const row of rows) Object.assign(row, JSON.parse(body));
    response.end(JSON.stringify(rows));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());

  const workFolder = mkdtempSync(join(tmpdir(), 'photos-'));
  mkdirSync(join(workFolder, 'lisbon-pt'));
  const photos = ['1', '2', '3'].map((id) => ({ id, file: `${id}.jpg`, credit: { text: `Author ${id} / Pixabay`, url: `https://pixabay.com/photos/id-${id}/` }, license: 'x', about: '', reason: '' }));
  for (const { file } of photos) writeFileSync(join(workFolder, 'lisbon-pt', file), `picture ${file}`);
  saveJson(join(workFolder, 'lisbon-pt', 'choices.json'), { cityId: lisbon.id, city: 'Lisbon', country: 'Portugal', landmark, photos });
  const address = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const lines: string[] = [];
  const env: NodeJS.ProcessEnv = { EXPO_PUBLIC_SUPABASE_URL: address, SUPABASE_SECRET_KEY: KEY };
  return {
    tables, calls, lines, address, env, workFolder,
    writes: () => calls.filter(({ method }) => method !== 'GET'),
    run: (...args: string[]) => savePhoto(['lisbon-pt', ...args], { workFolder, env, log: (line) => void lines.push(line) }),
  };
}

test('only the picked photo is saved on the city, and running it again changes nothing', async (t) => {
  const { run, tables, writes, address, lines } = await setUp(t, { landmark: null });
  await run('2');
  const path = `place-photos/cities/${lisbon.id}/pixabay-2.jpg`;
  assert.deepEqual(writes().map(({ method, url }) => [method, url.pathname]), [['POST', `/storage/v1/object/${path}`], ['PATCH', '/rest/v1/cities']]);
  assert.equal(writes()[0].body, 'picture 2.jpg');
  assert.equal(writes()[0].headers['content-type'], 'image/jpeg');
  assert.deepEqual(tables.cities[0], {
    id: lisbon.id, name: 'Lisbon', photo_url: `${address}/storage/v1/object/public/${path}`, photo_credit: 'Author 2 / Pixabay', photo_source: 'https://pixabay.com/photos/id-2/',
  });
  await run('2');
  assert.equal(writes().length, 2);
  assert.match(lines.at(-1)!, /already has this photo/);
});

test('a landmark is found by either of its names, and only among open sights', async (t) => {
  const { run, tables, calls } = await setUp(t);
  await run('1');
  assert.deepEqual(tables.places.map(({ photo_credit }) => photo_credit), ['Author 1 / Pixabay', null]);
  const asked = calls[0].url.searchParams;
  assert.equal(asked.get('kind'), 'in.(sight,culture,worship,outdoors,fun)');
  assert.equal(asked.get('is_closed'), 'is.false');
});

test('a name that fits none or several saves nothing, and --id settles it', async (t) => {
  const none = await setUp(t, { landmark: 'Belém Castle' });
  await assert.rejects(none.run('1'), /No sight near Lisbon is called Belém Castle[^]*--id a[^]*--id b/);
  const two = await setUp(t, { sights: [sight('a', 'Belém Tower'), sight('b', 'Belém Tower'), sight('far', 'Belém Tower', { latitude: lisbon.latitude + 1 })] });
  await assert.rejects(two.run('1'), /^Error: 2 sights near Lisbon/);
  await assert.rejects(two.run('1', '--id', 'far'), /not an open sight near Lisbon/);
  assert.deepEqual([...none.writes(), ...two.writes()], []);
  await two.run('1', '--id', 'b');
  assert.deepEqual(two.tables.places.map(({ photo_url }) => photo_url !== null), [false, true, false]);
});

test('if the file is not saved, the place keeps what it had', async (t) => {
  const { run, tables } = await setUp(t, { landmark: null, uploadStatus: 404 });
  await assert.rejects(run('1'), /may not have the place-photos bucket/);
  assert.equal(tables.cities[0].photo_url, null);
});

test('the real database needs --real, and nothing is saved without a pick', async (t) => {
  const { run, env, calls, workFolder } = await setUp(t);
  for (const args of [[], ['0'], ['two']]) await assert.rejects(run(...args), /Say which photo you picked/);
  await assert.rejects(run('4'), /from 1 to 3/);
  await assert.rejects(savePhoto(['../lisbon-pt', '1'], { workFolder, env, log: () => {} }), /no photos to pick from/);
  await assert.rejects(run('1', '--real'), /leave out --real/);
  env.EXPO_PUBLIC_SUPABASE_URL = 'https://sample.supabase.co';
  await assert.rejects(run('1'), /The real one needs --real/);
  assert.equal(calls.length, 0);
});
