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
import { samplePlaces } from './fixtures/sample-area.ts';
import { readJson, saveJson } from './lib/files.ts';
import { clipIdFor, sendShort } from './send.ts';

const ID = 'tower-20261228';
const NEW_YORK = 5128581;
const LOCAL = 'http://127.0.0.1:54321';
const FOOTAGE = [1, 2].map((id) => ({ id: String(id), author: `Author ${id}`, url: `https://example.com/${id}`, license: 'https://example.com/license' }));

type Row = Record<string, unknown>;

/** A finished short, an empty database, and a Mux that makes a video of any file it gets. */
function setUp(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'send-'));
  t.after(() => rmSync(root, { recursive: true }));
  const folder = join(root, ID);
  mkdirSync(folder);
  saveJson(join(folder, 'request.json'), { id: ID, format: 'quick', topic: 'Tower', city: 'New York', areaId: null });
  saveJson(join(folder, 'script.json'), { shotList: { id: ID, format: 'quick', city: 'New York', title: 'Tower', segments: [] }, places: [] });
  saveJson(join(folder, 'render.json'), { file: `${ID}.mp4`, credits: { footage: FOOTAGE, music: 'Song by Artist', hasAiVoice: false }, track: { file: 'song.mp3' } });
  saveJson(join(folder, 'final-check.json'), { checks: [], lookAt: [] });
  writeFileSync(join(folder, `${ID}.mp4`), 'a video');

  const tables: Record<string, Row[]> = { clips: [], strae_shorts: [], licenses: [] };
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
      const row = { status_reason: null, video_playback_id: null, revoked_at: null, ...JSON.parse(body) };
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
        assert.match(test, /^eq\./);
        return row[name] === test.slice(3);
      }),
    );
    if (method === 'PATCH') {
      for (const row of found) Object.assign(row, JSON.parse(body));
      for (const row of found) world.statuses.add(row.status);
    }
    const columns = searchParams.get('select')!.split(',');
    return json(found.map((row) => Object.fromEntries(columns.map((column) => [column, row[column]]))));
  }
  return world;
}

const videosMade = (world: ReturnType<typeof setUp>) => [...world.uploads.values()].filter((state) => state === 'has-file').length;

test('saves the clip with its upload ID and records, then sends the file, then leaves it in review', async (t) => {
  const world = setUp(t);
  await world.send();
  assert.deepEqual(world.steps, ['POST mux uploads', 'POST clips', 'POST strae_shorts', 'POST licenses', 'PUT /link', 'PATCH clips']);
  const [clip] = world.tables.clips;
  assert.equal(clip.id, clipIdFor(ID));
  assert.equal(clip.source, 'strae-short');
  assert.equal(clip.status, 'in-review');
  assert.equal(clip.video_upload_id, 'upload-1');
  assert.equal(clip.city_id, NEW_YORK);
  assert.equal(clip.caption, undefined, 'the reviewer writes it');
  const [license] = world.tables.licenses;
  assert.equal(license.kind, 'stock');
  assert.equal(license.clip_id, clip.id);
  // It outlives the clip, so it has to name the footage itself.
  assert.equal(license.proof_method, `Short ${ID}, footage: ${FOOTAGE.map(({ url }) => url).join(' ')}`);
  assert.deepEqual([...world.statuses].filter(Boolean), ['uploading', 'in-review']);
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
  assert.deepEqual(short.footage, FOOTAGE);
});

test('a second run changes nothing', async (t) => {
  for (const status of ['in-review', 'team-only', 'live']) {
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
  for (const step of ['POST mux uploads', 'POST clips', 'POST strae_shorts', 'POST licenses', 'PUT /link', 'PATCH clips']) {
    const world = setUp(t);
    world.stopAt = step;
    await assert.rejects(world.send(), /./, step);
    world.stopAt = '';
    await world.send();
    assert.deepEqual(Object.values(world.tables).map((rows) => rows.length), [1, 1, 1], step);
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
  saveJson(file, { ...render, credits: { ...render.credits, footage: FOOTAGE.slice(1) } });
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
