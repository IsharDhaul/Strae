import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { video } from '../config.ts';
import { samplePlaces } from '../fixtures/sample-area.ts';
import { readJson, saveJson } from '../lib/files.ts';
import { clipKey, markUsed, recentlyUsed } from '../lib/used-clips.ts';
import { runShort } from '../run.ts';
import type { FoundClip } from '../sources/source.ts';
import { chooseClips, chosenFirst, footageStage, mixClips, rankClips, type FootageResult } from './footage.ts';

const fixtures = join(import.meta.dirname, '../fixtures');
const search = readJson<{ hits: { id: number }[] }>(join(fixtures, 'pixabay-search.json'));
const KEY = 'fake-key-for-tests';
const ID = 'bridge-20261228';
const NOW = new Date('2026-12-28T12:00:00Z');
// What the saved search holds.
const TALL = 'pixabay-117949';
const WIDE = 'pixabay-117954';

type Reply = () => Response;
const found = (hits: object[] = search.hits): Reply => () => Response.json({ hits });
const file = (type = 'video/mp4'): Reply => () => new Response('a video', { headers: { 'content-type': type } });
const failed = (status: number): Reply => () => new Response(`Error for key ${KEY}`, { status });

/** A short with its script done, and a stand-in for Pixabay. */
function setUp({ searches = [] as Reply[], downloads = [] as Reply[], shots = 2, script = {}, chosen = undefined as string[] | undefined } = {}) {
  const workFolder = mkdtempSync(join(tmpdir(), 'shorts-'));
  const folder = join(workFolder, ID);
  mkdirSync(folder);
  const segment = {
    voice: null,
    screenText: 'Get up early',
    query: 'Brooklyn Bridge New York',
    backupQuery: 'Brooklyn Bridge at night',
    mustShow: 'A bridge',
    placeId: null,
    sourceUrl: null,
    clips: chosen,
  };
  saveJson(join(folder, 'request.json'), { id: ID, format: 'quick', topic: 'Bridge', city: 'New York', areaId: null });
  saveJson(join(folder, 'script.json'), { shotList: { segments: Array(shots).fill(segment) }, places: [], ...script });

  const asked: URL[] = [];
  const lines: string[] = [];
  const setup = {
    workFolder,
    placesFolder: samplePlaces(workFolder),
    env: { PIXABAY_API_KEY: KEY, SHORTS_MAX_USD_PER_SHORT: '0.50' },
    log: (line: string) => void lines.push(line),
    retryWaitMs: 0,
    now: NOW,
    fetch: (async (address) => {
      const url = new URL(String(address));
      asked.push(url);
      return url.host === 'pixabay.com' ? (searches.shift() ?? found())() : (downloads.shift() ?? file())();
    }) as typeof fetch,
  };
  const run = () => runShort(['--resume', ID], setup, [footageStage]);
  return {
    setup, run, asked, lines, folder, workFolder,
    searched: () => asked.filter(({ host }) => host === 'pixabay.com'),
    result: () => readJson<FootageResult>(join(folder, 'footage.json')),
  };
}

test('each shot gets its own sharp, long enough, real clip, and only those are downloaded', async () => {
  const { run, result, folder, asked, searched } = setUp();
  await run();
  const { shots } = result();
  assert.deepEqual(shots.map(({ clip }) => clipKey(clip)), [TALL, WIDE]);
  for (const { clip, options, seconds, file } of shots) {
    assert.ok(clip.file.width >= video.width && clip.file.height >= video.height);
    assert.ok(clip.seconds >= seconds + 1);
    // Left out: other places, one that is not sharp, and one marked as AI-made.
    assert.deepEqual(options.map(clipKey).sort(), [TALL, WIDE]);
    assert.ok(existsSync(join(folder, file)));
  }
  assert.equal(asked.length - searched().length, 2);
});

test('a clip is left out for any one reason alone', async () => {
  const tall = search.hits.find(({ id }) => `pixabay-${id}` === TALL)!;
  const tryWith = (change: object) => setUp({ shots: 1, searches: [found([{ ...tall, ...change }]), found([])] }).run();
  await tryWith({});
  // Pixabay's mark is not in its docs, so a clip without one still counts.
  await tryWith({ isAiGenerated: undefined });
  const small = { url: 'https://cdn.pixabay.com/x.mp4', width: 720, height: 1280, size: 1 };
  for (const change of [
    { isAiGenerated: true },
    // Our Gemini key is on the free plan, where Google may train on the frames.
    { noAiTraining: true },
    { type: 'animation' },
    { duration: 7 },
    { videos: { large: { url: 'https://cdn.pixabay.com/x.mp4', width: 1080, height: 1920, size: 300_000_000 } } },
    { videos: { large: { ...small, url: '', width: 2160, height: 3840 }, small } },
    { heading: 'Beach', tags: 'sea, waves', description: 'Waves on a beach' },
  ]) {
    await assert.rejects(tryWith(change), /No footage fits shot 1/, JSON.stringify(change));
  }
});

test('the credit has the clip ID, author, page and license', async () => {
  const { run, result } = setUp({ shots: 1 });
  await run();
  const { clip } = result().shots[0];
  assert.deepEqual(clip.credit, { id: '117949', author: 'Sample Author 5', url: 'https://pixabay.com/videos/id-117949/' });
  assert.match(clip.license, /^https:\/\/pixabay\.com\/service\/license/);
});

test('the search asks for real, safe and sharp footage', async () => {
  const { run, searched } = setUp({ shots: 1 });
  await run();
  const asked = Object.fromEntries(searched()[0].searchParams);
  assert.deepEqual(asked, {
    q: 'Brooklyn Bridge New York', video_type: 'film', safesearch: 'true', min_height: '1920', per_page: '200', key: KEY,
  });
});

test('the same search is not sent again for 24 hours', async () => {
  const { setup, run, searched, folder } = setUp();
  await run();
  // Two shots with the same two searches.
  assert.equal(searched().length, 2);
  const again = async (hours: number) => {
    rmSync(join(folder, 'footage.json'));
    setup.now = new Date(NOW.getTime() + hours * 3_600_000);
    await run();
    return searched().length;
  };
  assert.equal(await again(23), 2);
  assert.equal(await again(25), 4);
});

test('the key is never printed or saved, whatever goes wrong', async () => {
  const lost: Reply = () => {
    throw new Error(`could not fetch https://pixabay.com/api/videos/?key=${KEY}`);
  };
  for (const reply of [failed(400), lost, found([{ id: 'wrong shape' }])]) {
    const { run, lines, workFolder } = setUp({ searches: [reply, reply, reply] });
    const error: Error = await run().then(() => assert.fail('should not work'), (reason) => reason);
    const kept = readdirSync(workFolder, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => readFileSync(join(entry.parentPath, entry.name), 'utf8'));
    for (const text of [...kept, ...lines, error.message, String(error.stack), String(error.cause)]) assert.ok(!text.includes(KEY));
  }
  const { run, workFolder } = setUp();
  await run();
  for (const name of readdirSync(join(workFolder, 'searches'))) {
    assert.ok(!readFileSync(join(workFolder, 'searches', name), 'utf8').includes(KEY));
  }
});

test('the whole stage gets two retries, however many calls it makes', async () => {
  const once = setUp({ searches: [failed(429)], downloads: [failed(503)] });
  await once.run();
  const { run } = setUp({ searches: [failed(429)], downloads: [failed(503), failed(503)] });
  await assert.rejects(run(), /Pixabay answered with error 503/);
});

test('a broken download is never kept as a clip', async () => {
  const cutShort: Reply = () => new Response('half', { headers: { 'content-type': 'video/mp4', 'content-length': '999' } });
  for (const [reply, message] of [[cutShort, /could not be reached/], [file('text/html'), /No footage/]] as const) {
    const { run, folder } = setUp({ shots: 1, downloads: [reply, reply, reply] });
    await assert.rejects(run(), message);
    assert.deepEqual(readdirSync(join(folder, 'raw')), []);
  }
});

test('a clip whose file is gone is replaced by the next one', async () => {
  const { run, result } = setUp({ shots: 1, downloads: [failed(404)] });
  await run();
  const { clip, options } = result().shots[0];
  assert.equal(clipKey(clip), WIDE);
  assert.deepEqual(options.map(clipKey), [WIDE]);
});

test('a saved search that no longer fits is asked again', async () => {
  const { run, searched, workFolder, folder } = setUp({ shots: 1 });
  await run();
  const searches = join(workFolder, 'searches');
  for (const name of readdirSync(searches)) saveJson(join(searches, name), { savedAt: NOW.toISOString(), answer: { hits: [{}] } });
  rmSync(join(folder, 'footage.json'));
  await run();
  assert.equal(searched().length, 4);
});

test('resuming keeps the clips that were already downloaded', async () => {
  const { run, asked } = setUp({ downloads: [file(), failed(503), failed(503), failed(503)] });
  await assert.rejects(run(), /error 503/);
  const before = asked.length;
  await run();
  assert.equal(asked.length, before + 1);
});

test('a clip another short used for this city lately is skipped', async () => {
  const used = setUp({ shots: 1 });
  markUsed(join(used.workFolder, 'used-clips.json'), { id: 'other', city: 'New York' }, [TALL], NOW);
  await used.run();
  assert.equal(clipKey(used.result().shots[0].clip), WIDE);
});

test('a used clip comes back after 30 days, for another city, and for the same short', () => {
  const list = join(mkdtempSync(join(tmpdir(), 'shorts-')), 'used-clips.json');
  markUsed(list, { id: 'first', city: 'New York' }, ['a', 'b'], NOW);
  // Finished again with another clip, so "b" is free.
  markUsed(list, { id: 'first', city: 'New York' }, ['a'], NOW);
  const after = (days: number, id = 'second', city = 'new york') =>
    [...recentlyUsed(list, { id, city }, new Date(NOW.getTime() + days * 86_400_000))];
  assert.deepEqual(after(29), ['a']);
  assert.deepEqual(after(31), []);
  // Running the finished short again must not block its clip for longer.
  markUsed(list, { id: 'first', city: 'New York' }, ['a'], new Date(NOW.getTime() + 20 * 86_400_000));
  assert.deepEqual(after(31), []);
  assert.deepEqual(after(0, 'first'), []);
  assert.deepEqual(after(0, 'second', 'Lisbon'), []);
});

function clip(id: string, about: string, isTall = false): FoundClip {
  const [width, height] = isTall ? [1080, 1920] : [3840, 2160];
  return { source: 'pixabay', credit: { id, author: 'a', url: 'https://example.com' }, license: 'x', seconds: 20, about, noAiTraining: false, file: { url: 'x', width, height, bytes: 1 } };
}
const idsOf = (clips: FoundClip[]) => clips.map(({ credit }) => credit.id);

test('the right place comes before the right city, and that before a tall clip', () => {
  const clips = [
    clip('wide', 'bridge at sunrise'),
    clip('tall', 'bridge at sunrise', true),
    clip('city', 'New York bridge at sunrise'),
    clip('place', 'Brooklyn Bridge, New York, sunrise'),
    clip('beach', 'waves at sunrise', true),
    clip('york', 'York bridge at sunrise'),
  ];
  const ranked = idsOf(rankClips(clips, 'bridge sunrise light', { place: 'Brooklyn Bridge', city: 'New York' }));
  assert.deepEqual(ranked, ['place', 'city', 'tall', 'wide', 'york']);
});

test('naming the city is not enough to fit the search', () => {
  const names = { place: null, city: 'New York' };
  const clips = [
    clip('wheel', 'Ferris wheel at Coney Island, Brooklyn, New York City', true),
    clip('bridge', 'Brooklyn Bridge, New York'),
    clip('walkway', 'Brooklyn Bridge walkway, New York'),
  ];
  assert.deepEqual(idsOf(rankClips(clips, 'Brooklyn Bridge walkway morning New York', names)), ['walkway', 'bridge']);
  assert.deepEqual(idsOf(rankClips(clips, 'New York', names)), ['wheel', 'bridge', 'walkway']);
});

test('a city that is also an ordinary word needs its capital', () => {
  const clips = [clip('thailand', 'nice beach in Thailand', true), clip('nice', 'Promenade beach, Nice, France')];
  assert.deepEqual(idsOf(rankClips(clips, 'beach', { place: null, city: 'Nice' })), ['nice', 'thailand']);
});

test('accents make no difference, and a capital still does', () => {
  const clips = [clip('lower', 'beach in cancun'), clip('accent', 'beach, Cancún'), clip('plain', 'beach, Cancun')];
  for (const city of ['Cancun', 'Cancún']) assert.deepEqual(idsOf(rankClips(clips, 'beach', { place: null, city })), ['accent', 'plain', 'lower']);
});

test('the clips Claude chose come first, and other places are left out of the searches', async () => {
  const abroad = { ...search.hits.find(({ id }) => `pixabay-${id}` === TALL)!, id: 5, tags: 'Brooklyn Bridge, copy, Japan', heading: 'Bridge', description: '' };
  const picked = { ...clip('picked', 'Bridge', true), file: { url: 'https://cdn.pixabay.com/picked.mp4', width: 1080, height: 1920, bytes: 1 } };
  const { run, result, lines } = setUp({ shots: 1, chosen: ['pixabay-picked', 'pixabay-gone'], script: { clips: [clip('other', ''), picked] }, searches: [found([...search.hits, abroad]), found()] });
  await run();
  assert.deepEqual(result().shots[0].options.map(clipKey), ['pixabay-picked', TALL, WIDE]);
  assert.ok(lines.some((line) => /Skipped \d+ clips whose text names another/.test(line)));
  assert.deepEqual(idsOf(chosenFirst([picked], [clip('a', ''), picked])), ['picked', 'a']);
});

test('the third choice comes from the backup search', () => {
  const list = (ids: string) => [...ids].map((id) => clip(id, ''));
  assert.deepEqual(idsOf(mixClips(list('abcdef'), list('axyz'))), ['a', 'b', 'x', 'c', 'd', 'e']);
  assert.deepEqual(idsOf(mixClips(list('abc'), list('ab'))), ['a', 'b', 'c']);
  assert.deepEqual(idsOf(mixClips(list('abcdef'), list('xyz'))), ['a', 'b', 'x', 'c', 'd', 'e']);
  assert.deepEqual(idsOf(mixClips([], list('xy'))), ['x', 'y']);
});

test('no clip is used twice, even if that means a second choice', () => {
  const [a, b] = [clip('a', ''), clip('b', '')];
  assert.deepEqual(idsOf(chooseClips([[a, b], [a]])), ['b', 'a']);
  assert.throws(() => chooseClips([[a], [a]]), /Not enough different clips/);
  assert.throws(() => chooseClips([[a], []]), /shot 2/);
});
