// Runs the whole command against stand-ins for the database and Mux. Mux's answers are saved real ones.

import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';

import type { ShortCredits } from '../../src/lib/shapes.ts';
import tooLate from '../video/saved/upload-cancel-too-late.json' with { type: 'json' };
import uploadDone from '../video/saved/upload-done.json' with { type: 'json' };
import uploadLink from '../video/saved/upload-link.json' with { type: 'json' };
import uploadWaiting from '../video/saved/upload-waiting.json' with { type: 'json' };
import videoReady from '../video/saved/video-status-ready.json' with { type: 'json' };
import { SAMPLE_AREA, samplePlaces } from './fixtures/sample-area.ts';
import { readJson, saveJson } from './lib/files.ts';
import { homeOf } from './lib/other-place.ts';
import { clipIdFor, sendShort, shownWords } from './send.ts';
import type { FootageCheckResult } from './stages/footage-check.ts';
import { unprovenClips } from './stages/final-check.ts';

const ID = 'tower-20261228';
const NEW_YORK = 5128581;
const LOCAL = 'http://127.0.0.1:54321';
const FOOTAGE = [1, 2].map((id) => ({ id: String(id), author: `Author ${id}`, url: `https://example.com/${id}`, license: 'https://example.com/license' }));
const TOWER = { id: 'overture-tower', name: 'Old Tower' };
const PARK = { id: 'overture-park', name: 'River Park' };
/** The first clip has no proof of the city. The second shows the tower. */
const MARKED = [{ ...FOOTAGE[0], checkByEye: true }, { ...FOOTAGE[1], checkByEye: false }];

/** One entry for each picture of the cut. */
const SHOWN = ['Old towers', 'Old towers', null, 'Old towers', 'Look up'].map((text) => ({ clip: 'pixabay-1', text }));
const WORDS = ['New York', 'Old towers', 'Look up'];

type Row = Record<string, unknown>;

/** What the footage check saved. `placeIds` has the confirmed place of each shot. */
function checkOf(placeIds: (string | null)[], footage = FOOTAGE) {
  return {
    shots: footage.map(({ license, ...credit }, i) => ({
      shot: i + 1, seconds: 3.5, file: `raw/${i}.mp4`, screenText: null, placeId: placeIds[i] ?? null,
      clip: { source: 'pixabay', credit, license, seconds: 10, about: 'a tower' },
    })),
    leftOut: [],
    checks: footage.map(({ id, url }, i) => ({ shot: i + 1, clip: `pixabay-${id}`, url, problems: [], placeConfirmed: false, reason: '', citySeen: i === 0 ? null : 'the skyline' })),
    questions: '',
  };
}

/** `pictures` has the shot and the frames of each picture, in order. */
const cutOf = (pictures: [of: number, frames: number][]) => ({
  shots: pictures.map(([of, frames], i) => ({ clip: `pixabay-${of + 1}`, file: `build/${i}.mp4`, frames, of, text: null })),
  endCardFrames: 60, totalSeconds: 9, music: { file: 'song.mp3', start: 0, hasDrop: false },
});

/** A finished short, an empty database, and a Mux that makes a video of any file it gets. */
function setUp(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'send-'));
  t.after(() => rmSync(root, { recursive: true }));
  const folder = join(root, ID);
  mkdirSync(folder);
  saveJson(join(folder, 'request.json'), { id: ID, format: 'quick', topic: 'Tower', city: 'New York', areaId: null });
  saveJson(join(folder, 'script.json'), { shotList: { id: ID, format: 'quick', city: 'New York', title: 'Tower', segments: [{ placeId: PARK.id }, { placeId: TOWER.id }] }, places: [PARK, TOWER] });
  // The script names the park too, but the footage check could not confirm it.
  saveJson(join(folder, 'footage-check.json'), checkOf([null, TOWER.id]));
  saveJson(join(folder, 'cut.json'), cutOf([[0, 30], [0, 45], [1, 60], [0, 30], [1, 60]]));
  saveJson(join(folder, 'render.json'), { file: `${ID}.mp4`, shown: SHOWN, cityLabel: 'New York', credits: { footage: FOOTAGE, music: 'Song by Artist', hasAiVoice: false }, track: { file: 'song.mp3' } });
  saveJson(join(folder, 'final-check.json'), { checks: [], lookAt: [] });
  writeFileSync(join(folder, `${ID}.mp4`), 'a video');

  const tables: Record<string, Row[]> = {
    clips: [], strae_shorts: [], licenses: [], clip_places: [],
    places: [{ id: 'our-tower', overture_id: TOWER.id }, { id: 'our-park', overture_id: PARK.id }],
  };
  /** Mux's side of each upload link: what became of it. */
  const uploads = new Map<string, 'waiting' | 'has-file' | 'cancelled'>();
  const steps: string[] = [];
  const world = {
    tables,
    uploads,
    steps,
    folder,
    log: [] as string[],
    waits: 0,
    statuses: new Set<unknown>(),
    /** The step that fails as if the computer lost power, named as in `steps`. */
    stopAt: '',
    isWebhookOn: true,
    videoStatus: 'ready',
    isCancelTooLate: false,
    env: { EXPO_PUBLIC_SUPABASE_URL: LOCAL, SUPABASE_SECRET_KEY: 'db', MUX_TOKEN_ID: 'id', MUX_TOKEN_SECRET: 'secret' } as NodeJS.ProcessEnv,
    /** What video-webhook does when Mux says a video is ready. */
    deliver() {
      for (const clip of tables.clips) {
        if (uploads.get(String(clip.video_upload_id)) !== 'has-file' || clip.video_playback_id) continue;
        Object.assign(clip, { status: 'processing', video_playback_id: 'sample-playback' });
      }
    },
    send: (...args: string[]) =>
      sendShort(args.length > 0 ? args : [ID], {
        workFolder: root,
        placesFolder: samplePlaces(root),
        env: world.env,
        log: (line) => world.log.push(line),
        wait: async () => {
          world.waits += 1;
          if (world.isWebhookOn) world.deliver();
        },
      }),
  };

  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
  t.mock.method(globalThis, 'fetch', async (input: string | URL, init: RequestInit) => {
    const url = new URL(input);
    const method = init.method!;
    const step = `${method} ${url.pathname.replace('/rest/v1/', '').replace('/video/v1/', 'mux ').replace(/upload-\d+/, 'ID')}`;
    if (method !== 'GET') steps.push(step);
    if (world.stopAt === step) throw new Error('stopped');
    if (url.host === 'api.mux.com') return mux(url, method);
    if (url.host === 'example.com') {
      assert.equal(await (init.body as Blob).text(), 'a video');
      // Mux takes a file for a cancelled link, but makes no video of it.
      if (uploads.get(url.searchParams.get('id')!) === 'waiting') uploads.set(url.searchParams.get('id')!, 'has-file');
      return new Response(null, { status: 200 });
    }
    assert.equal(url.origin, new URL(world.env.EXPO_PUBLIC_SUPABASE_URL!).origin);
    return database(url, method, init.body as string);
  });

  function mux({ pathname }: URL, method: string): Response {
    if (pathname.includes('/assets/')) return json({ data: { ...videoReady.data, status: world.videoStatus } });
    if (method === 'POST') {
      const id = `upload-${uploads.size + 1}`;
      uploads.set(id, 'waiting');
      return json({ data: { ...uploadLink.data, id, url: `https://example.com/link?id=${id}` } }, 201);
    }
    const id = pathname.split('/')[4];
    if (pathname.endsWith('/cancel')) {
      if (world.isCancelTooLate) uploads.set(id, 'has-file');
      if (uploads.get(id) !== 'waiting') return json(tooLate, 400);
      uploads.set(id, 'cancelled');
      return json(uploadWaiting);
    }
    if (uploads.get(id) === 'has-file') return json(uploadDone);
    return json({ data: { ...uploadWaiting.data, status: uploads.get(id) } });
  }

  function database({ pathname, searchParams }: URL, method: string, body: string): Response {
    const table = pathname.split('/').at(-1)!;
    const rows = tables[table];
    if (method === 'POST') {
      const sent = JSON.parse(body) as Row | Row[];
      if (Array.isArray(sent)) {
        assert.equal(table, 'clip_places');
        assert.ok(tables.clips.some(({ id }) => sent.every((row) => row.clip_id === id)), 'the clip has to be there first');
        assert.ok(!sent.some((row) => rows.some(({ place_id }) => place_id === row.place_id)), 'a place is on a clip once');
        rows.push(...sent);
        return json(sent, 201);
      }
      const row = { status_reason: null, video_playback_id: null, revoked_at: null, ...sent } as Row;
      if (table === 'clips' && rows.some(({ id }) => id === row.id)) return json({ code: '23505' }, 409);
      if (table !== 'clips') assert.ok(tables.clips.some(({ id }) => id === row.clip_id), 'the clip has to be there first');
      rows.push(row);
      world.statuses.add(row.status);
      return json([row], 201);
    }
    const found = rows.filter((row) =>
      [...searchParams].every(([name, test]) => {
        if (name === 'select') return true;
        if (test === 'is.null') return row[name] === null;
        if (test === 'not.is.null') return row[name] !== null;
        if (test.startsWith('in.')) return test.slice(4, -1).split(',').includes(`"${row[name]}"`);
        assert.match(test, /^eq\./);
        return row[name] === test.slice(3);
      }),
    );
    if (method === 'PATCH') {
      for (const row of found) Object.assign(row, JSON.parse(body));
      for (const row of found) world.statuses.add(row.status);
    }
    if (method === 'DELETE') tables[table] = rows.filter((row) => !found.includes(row));
    const columns = searchParams.get('select')!.split(',');
    return json(found.map((row) => Object.fromEntries(columns.map((column) => [column, row[column]]))));
  }
  return world;
}

const videosMade = (world: ReturnType<typeof setUp>) => [...world.uploads.values()].filter((state) => state === 'has-file').length;

test('saves the clip with its upload ID and records, then sends the file, then leaves it in review', async (t) => {
  const world = setUp(t);
  await world.send();
  assert.deepEqual(world.steps, ['POST mux uploads', 'POST clips', 'POST clip_places', 'POST strae_shorts', 'POST licenses', 'PUT /link', 'PATCH clips']);
  const [clip] = world.tables.clips;
  assert.equal(clip.id, clipIdFor(ID));
  assert.equal(clip.source, 'strae-short');
  assert.equal(clip.status, 'in-review');
  assert.equal(clip.video_upload_id, 'upload-1');
  assert.equal(clip.city_id, NEW_YORK);
  assert.equal(clip.caption, '', 'a script without a draft leaves it to the reviewer');
  const [license] = world.tables.licenses;
  assert.equal(license.kind, 'stock');
  assert.equal(license.clip_id, clip.id);
  // It outlives the clip, so it has to name the footage itself.
  assert.equal(license.proof_method, `Short ${ID}, footage: ${FOOTAGE.map(({ url }) => url).join(' ')}`);
  assert.deepEqual([...world.statuses].filter(Boolean), ['uploading', 'in-review']);
});

test('the drafted caption is on the clip for the reviewer, and does not make it live', async (t) => {
  const world = setUp(t);
  const file = join(world.folder, 'script.json');
  saveJson(file, { ...readJson<object>(file), caption: 'A slow walk by the water' });
  await world.send();
  assert.equal(world.tables.clips[0].caption, 'A slow walk by the water');
  assert.equal(world.tables.clips[0].status, 'in-review');
});

test('the footage credits are what the app reads', async (t) => {
  const world = setUp(t);
  await world.send();
  const [short] = world.tables.strae_shorts;
  const credits: ShortCredits = {
    footage: (short.footage as ShortCredits['footage']).map(({ author, url }) => ({ author, url })),
    music: short.music_credit as string,
    hasAiVoice: false,
  };
  assert.deepEqual(credits, { footage: FOOTAGE.map(({ author, url }) => ({ author, url })), music: 'Song by Artist', hasAiVoice: false });
  assert.deepEqual(short.footage, MARKED);
});

test('a second run changes nothing', async (t) => {
  for (const status of ['in-review', 'live']) {
    const world = setUp(t);
    await world.send();
    world.tables.clips[0].status = status;
    const before = structuredClone(world.tables);
    world.steps.length = 0;
    await world.send();
    assert.deepEqual(world.steps, []);
    assert.deepEqual(world.tables, before);
    assert.match(world.log.at(-1)!, /already sent/);
    t.mock.restoreAll();
  }
});

test('a run that stops at any step carries on with one clip and one video', async (t) => {
  for (const step of ['POST mux uploads', 'POST clips', 'POST clip_places', 'POST strae_shorts', 'POST licenses', 'PUT /link', 'PATCH clips']) {
    const world = setUp(t);
    world.stopAt = step;
    await assert.rejects(world.send(), /./, step);
    world.stopAt = '';
    await world.send();
    assert.deepEqual(['clips', 'clip_places', 'strae_shorts', 'licenses'].map((table) => world.tables[table].length), [1, 1, 1, 1], step);
    assert.equal(world.tables.clips[0].status, 'in-review', step);
    assert.equal(videosMade(world), 1, step);
    t.mock.restoreAll();
  }
});

test('the old link is cancelled before the file is sent again', async (t) => {
  const world = setUp(t);
  world.stopAt = 'PUT /link';
  await assert.rejects(world.send(), /did not reach Mux/);
  world.stopAt = '';
  world.steps.length = 0;
  await world.send();
  assert.deepEqual(world.steps, ['PUT mux uploads/ID/cancel', 'POST mux uploads', 'PATCH clips', 'PUT /link', 'PATCH clips']);
  assert.deepEqual([...world.uploads.values()], ['cancelled', 'has-file']);
  assert.equal(world.tables.clips[0].video_upload_id, 'upload-2');
});

test('a file that reaches Mux just before the cancel is not sent again', async (t) => {
  const world = setUp(t);
  world.stopAt = 'PUT /link';
  await assert.rejects(world.send());
  world.stopAt = '';
  world.isCancelTooLate = true;
  await world.send();
  assert.equal(world.uploads.size, 1);
  assert.equal(world.tables.clips[0].status, 'in-review');
});

test('says that running it again won\'t help when Mux is ready and its message is lost', async (t) => {
  const world = setUp(t);
  world.isWebhookOn = false;
  await assert.rejects(world.send(), /Mux has the video ready, but its message has not reached.*Running this again won't fix/);
  world.waits = 0;
  await assert.rejects(world.send(), /Mux has the video ready/);
  assert.ok(world.waits < 10, 'the second run knows already, so it is quick');
  world.videoStatus = 'errored';
  await assert.rejects(world.send(), /Mux could not read the video.*won't fix/);
  world.videoStatus = 'preparing';
  await assert.rejects(world.send(), /still working on the video. Run it again/);
  assert.equal(world.tables.clips[0].status, 'uploading');
  assert.equal(videosMade(world), 1);
});

test('stops at a clip that was rejected or removed, and says why', async (t) => {
  for (const status of ['rejected', 'removed']) {
    const world = setUp(t);
    await world.send();
    Object.assign(world.tables.clips[0], { status, status_reason: 'Too dark' });
    await assert.rejects(world.send(), new RegExp(`${status}.*Too dark`));
    assert.equal(world.tables.clips[0].status, status);
    t.mock.restoreAll();
  }
});

test('never replaces a license that was ended', async (t) => {
  const world = setUp(t);
  world.stopAt = 'PUT /link';
  await assert.rejects(world.send());
  world.stopAt = '';
  world.tables.licenses[0].revoked_at = '2026-12-29';
  await assert.rejects(world.send(), /license of this clip was ended/);
  assert.equal(world.tables.licenses.length, 1);
  assert.equal(videosMade(world), 0);
});

test('stops when the short was made again with other footage', async (t) => {
  const world = setUp(t);
  await world.send();
  const file = join(world.folder, 'render.json');
  const render = readJson<{ credits: object }>(file);
  const other = [{ ...FOOTAGE[0], id: '3' }, FOOTAGE[1]];
  saveJson(file, { ...render, credits: { ...render.credits, footage: other } });
  await assert.rejects(world.send(), /other clips than the footage check/, 'only the video is new');
  saveJson(join(world.folder, 'footage-check.json'), checkOf([null, TOWER.id], other));
  const cut = cutOf([[0, 30], [1, 60]]);
  cut.shots[0].clip = 'pixabay-3';
  saveJson(join(world.folder, 'cut.json'), cut);
  await assert.rejects(world.send(), /other footage/);
});

test('refuses a short that may not go out, before it asks anyone anything', async (t) => {
  const world = setUp(t);
  const refuses = async (reason: RegExp) => {
    await assert.rejects(world.send(), reason);
    assert.deepEqual(world.steps, []);
  };
  await assert.rejects(world.send('../tower'), /no short with that ID/);
  await assert.rejects(world.send('other'), /no short with that ID/);
  await assert.rejects(world.send(ID, ID), /Say which short/);
  await assert.rejects(world.send(ID, '--live'), /Say which short/);

  const render = readJson<{ credits: object }>(join(world.folder, 'render.json'));
  saveJson(join(world.folder, 'render.json'), { ...render, credits: { ...render.credits, footage: [{ ...FOOTAGE[0], author: ' ' }] } });
  await refuses(/no author, link or license/);
  saveJson(join(world.folder, 'render.json'), { ...render, credits: { ...render.credits, hasAiVoice: true } });
  await refuses(/voice/);
  saveJson(join(world.folder, 'render.json'), render);

  saveJson(join(world.folder, 'not-for-publishing.json'), { reason: 'A logo' });
  await refuses(/must not go out/);
  rmSync(join(world.folder, 'not-for-publishing.json'));
  rmSync(join(world.folder, `${ID}.mp4`));
  await refuses(/video is missing/);
  rmSync(join(world.folder, 'final-check.json'));
  await refuses(/not passed the final check/);
});

test('only a database on this computer, unless --real is added', async (t) => {
  const world = setUp(t);
  await assert.rejects(world.send(ID, '--real'), /leave out --real/);
  for (const url of ['https://sample.supabase.co', 'http://127.0.0.1.example.com', 'http://192.168.1.5:54321']) {
    world.env.EXPO_PUBLIC_SUPABASE_URL = url;
    await assert.rejects(world.send(), (error: Error) => /needs --real/.test(error.message) && !error.message.includes(url));
  }
  world.env.EXPO_PUBLIC_SUPABASE_URL = 'postgresql://127.0.0.1:54322/postgres';
  await assert.rejects(world.send(), /has to be a web address/);
  assert.deepEqual(world.steps, []);

  world.env.EXPO_PUBLIC_SUPABASE_URL = 'https://sample.supabase.co';
  await world.send(ID, '--real');
  assert.equal(world.tables.clips[0].status, 'in-review');
});

/** Makes the saved records look like they did before places, marks and words were saved. */
function makeOld({ tables }: ReturnType<typeof setUp>) {
  tables.clip_places.length = 0;
  tables.strae_shorts[0].footage = FOOTAGE;
  tables.strae_shorts[0].shown_words = null;
}

test('saves the places the footage check confirmed, not all that the script has', async (t) => {
  const world = setUp(t);
  await world.send();
  // The tower's first picture comes after 30 and 45 frames of the other shot.
  assert.deepEqual(world.tables.clip_places, [{ clip_id: clipIdFor(ID), place_id: 'our-tower', at_second: 2.5, is_confirmed: true }]);
});

test('a place in two shots is saved once, from its first picture', async (t) => {
  const world = setUp(t);
  saveJson(join(world.folder, 'footage-check.json'), checkOf([TOWER.id, TOWER.id]));
  saveJson(join(world.folder, 'cut.json'), cutOf([[1, 30], [0, 45]]));
  await world.send();
  assert.deepEqual(world.tables.clip_places.map(({ place_id, at_second }) => [place_id, at_second]), [['our-tower', 0]]);
});

test('an older cut has one picture for each shot, and an older footage check no shot numbers', async (t) => {
  const world = setUp(t);
  const check = checkOf([PARK.id, TOWER.id]);
  saveJson(join(world.folder, 'footage-check.json'), { ...check, shots: check.shots.map(({ shot: _, ...rest }) => rest) });
  saveJson(join(world.folder, 'cut.json'), { shots: [{ clip: 'pixabay-1', file: 'a', frames: 105 }, { clip: 'pixabay-2', file: 'b', frames: 105 }], endCardFrames: 60, totalSeconds: 9 });
  await world.send();
  assert.deepEqual(world.tables.clip_places.map(({ place_id, at_second }) => [place_id, at_second]), [['our-park', 0], ['our-tower', 3.5]]);
  assert.deepEqual(world.tables.strae_shorts[0].footage, MARKED);
});

test('stops when the cut was made from other clips than the footage check has', async (t) => {
  const world = setUp(t);
  const right = cutOf([[0, 30], [1, 60]]);
  const { music: _, ...old } = right;
  const wrong = [
    { ...right, shots: [right.shots[0], { ...right.shots[1], clip: 'pixabay-9' }] },
    { ...right, shots: [...right.shots, { ...right.shots[1], of: 2 }] },
    { ...old, shots: right.shots.slice(0, 1) },
  ];
  for (const cut of wrong) {
    saveJson(join(world.folder, 'cut.json'), cut);
    await assert.rejects(world.send(), /cut was made from other clips/);
  }
  assert.deepEqual(world.steps, []);
  assert.equal(world.tables.clips.length, 0);
});

test('stops before anything is sent when the database lacks a place, and says what loads it', async (t) => {
  const world = setUp(t);
  world.tables.places.shift();
  await assert.rejects(world.send(), /does not have Old Tower.*Nothing was sent.*npm run load -- sample\n.*not in our checked places.*Make a new short then/);
  assert.deepEqual(world.steps, []);
  world.tables.places.push({ id: 'our-tower', overture_id: TOWER.id });
  await world.send();
  assert.equal(world.tables.clips[0].status, 'in-review');
});

test('marks the footage to check by eye with the rule of the final check', async (t) => {
  const world = setUp(t);
  await world.send();
  const check = readJson<FootageCheckResult>(join(world.folder, 'footage-check.json'));
  const lookAt = unprovenClips(check, homeOf(SAMPLE_AREA, 'New York'), SAMPLE_AREA.landmarks);
  const marked = (world.tables.strae_shorts[0].footage as typeof MARKED).filter(({ checkByEye }) => checkByEye);
  assert.deepEqual(marked.map(({ id }) => id), ['1']);
  assert.equal(lookAt.length, 1);
  assert.ok(lookAt[0].includes(marked[0].url));
});

test('an older short is the same short, and gets what is missing while its clip is in review', async (t) => {
  const world = setUp(t);
  await world.send();
  const complete = structuredClone(world.tables);
  makeOld(world);
  world.steps.length = 0;
  world.stopAt = 'PATCH strae_shorts';
  await assert.rejects(world.send());
  world.stopAt = '';
  await world.send();
  assert.deepEqual(world.tables, complete);
  assert.deepEqual(world.steps, ['POST clip_places', 'PATCH strae_shorts', 'PATCH strae_shorts']);
  assert.match(world.log.at(-1)!, /missing records were added/);
});

test('a place the reviewer took off does not come back', async (t) => {
  const world = setUp(t);
  await world.send();
  world.tables.clip_places.length = 0;
  await world.send();
  assert.equal(world.tables.clip_places.length, 0);
});

test('nothing is added once the clip is live, rejected or removed', async (t) => {
  for (const status of ['live', 'rejected', 'removed']) {
    const world = setUp(t);
    await world.send();
    makeOld(world);
    world.tables.licenses.length = 0;
    world.tables.clips[0].status = status;
    // Not even a place we lack matters now.
    world.tables.places.length = 0;
    const before = structuredClone(world.tables);
    world.steps.length = 0;
    if (status === 'live') await world.send();
    else await assert.rejects(world.send(), new RegExp(`was ${status}`));
    assert.deepEqual(world.steps, [], status);
    assert.deepEqual(world.tables, before, status);
    t.mock.restoreAll();
  }
});

test('a short made again after a run that stopped early keeps no place of the old one', async (t) => {
  const world = setUp(t);
  world.stopAt = 'POST strae_shorts';
  await assert.rejects(world.send());
  world.stopAt = '';
  assert.equal(world.tables.clip_places.length, 1);
  saveJson(join(world.folder, 'footage-check.json'), checkOf([PARK.id, null]));
  await world.send();
  assert.deepEqual(world.tables.clip_places.map(({ place_id, at_second }) => [place_id, at_second]), [['our-park', 0]]);
});

test('the words on screen are in order, without empty ones or the same twice in a row', () => {
  const shown = (...texts: (string | null)[]) => texts.map((text) => ({ clip: 'x', text }));
  assert.deepEqual(shownWords(shown('A', 'A', null, 'A', '', ' ', 'B', 'A'), null), ['A', 'B', 'A']);
  assert.deepEqual(shownWords(shown('A', 'B'), 'City'), ['City', 'A', 'B'], 'the city is above the first words');
  assert.deepEqual(shownWords(shown(null, 'B'), 'City'), ['City', 'B']);
  assert.deepEqual(shownWords(shown('A', 'B'), 'City', true), ['A', 'City', 'B'], 'or above the last');
  assert.deepEqual(shownWords(shown(null, null), null), []);
});

test('saves the words with the short, and the switch says its city once', async (t) => {
  const world = setUp(t);
  await world.send();
  assert.deepEqual(world.tables.strae_shorts[0].shown_words, WORDS);
  t.mock.restoreAll();

  const other = setUp(t);
  const script = join(other.folder, 'script.json');
  saveJson(script, { ...readJson<object>(script), style: 'switch' });
  const render = join(other.folder, 'render.json');
  const shown = ['This is not Rome', 'This is…', 'New York', 'New York'].map((text) => ({ clip: 'x', text }));
  saveJson(render, { ...readJson<object>(render), shown });
  await other.send();
  assert.deepEqual(other.tables.strae_shorts[0].shown_words, ['This is not Rome', 'This is…', 'New York']);
});

test('a short that only lacks its words gets them, and nothing else changes', async (t) => {
  const world = setUp(t);
  await world.send();
  world.tables.strae_shorts[0].shown_words = null;
  world.tables.clip_places.length = 0;
  world.steps.length = 0;
  await world.send();
  assert.deepEqual(world.steps, ['PATCH strae_shorts']);
  assert.deepEqual(world.tables.strae_shorts[0].shown_words, WORDS);
  assert.equal(world.tables.clip_places.length, 0, 'a place someone took off stays off');
});

test('stops when the short was made again with other words', async (t) => {
  const world = setUp(t);
  await world.send();
  const file = join(world.folder, 'render.json');
  saveJson(file, { ...readJson<object>(file), shown: [...SHOWN, { clip: 'pixabay-1', text: 'One more' }] });
  await assert.rejects(world.send(), /other footage, words or music/);
});
