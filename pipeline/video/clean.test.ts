// Runs the whole command against stand-ins for the database and Mux. Which clips are old enough is
// decided in the database, and tested in supabase/tests/delete_uploads.test.sql.

import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';

import { wrongLength } from '../../supabase/functions/_shared/video-webhook.ts';
import { clean } from './clean.ts';
import uploadDone from './saved/upload-done.json' with { type: 'json' };
import uploadWaiting from './saved/upload-waiting.json' with { type: 'json' };

const LOCAL = 'http://127.0.0.1:54321';

type Clip = Record<string, string | null>;
const rejected = (name: string): Clip => ({
  id: `${name}-clip`, status: 'rejected', status_reason: 'Too dark', reviewed_at: null,
  video_upload_id: `up-${name}`, video_asset_id: name, video_playback_id: `play-${name}`, created_at: '2026-12-01T00:00:00Z',
});

function setUp(t: TestContext) {
  const world = {
    old: [{ clip_id: 'old-clip', why: 'abandoned' }],
    clips: [
      { ...rejected('long'), source: 'user-upload', status_reason: wrongLength },
      { ...rejected('short'), source: 'strae-short', reviewed_at: '2026-12-02T00:00:00Z' },
      // These stay: a person's upload that a person rejected, a short nobody looked at, and a live short.
      { ...rejected('upload'), source: 'user-upload', reviewed_at: '2026-12-02T00:00:00Z' },
      { ...rejected('unseen'), source: 'strae-short' },
      { ...rejected('live'), source: 'strae-short', reviewed_at: '2026-12-02T00:00:00Z', status: 'live' },
    ] as Clip[],
    files: [] as { id: string; video_upload_id: string; video_asset_id: string | null; listed_at: string }[],
    /** The video each upload became. Null while Mux waits for it. */
    uploads: { 'up-long': 'long', 'up-short': 'short', 'up-old': 'old', 'up-open': null } as Record<string, string | null>,
    videos: new Set(['long', 'short', 'upload', 'unseen', 'live', 'old', 'not-ours']),
    brokenUpload: '',
    changes: [] as string[],
    log: [] as string[],
    env: { EXPO_PUBLIC_SUPABASE_URL: LOCAL, SUPABASE_SECRET_KEY: 'db-key', MUX_TOKEN_ID: 'id', MUX_TOKEN_SECRET: 'mux-key' } as NodeJS.ProcessEnv,
    run: (...args: string[]) => clean(args, { env: world.env, log: (line) => world.log.push(line) }),
  };
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

  t.mock.method(globalThis, 'fetch', async (input: string | URL, init: RequestInit) => {
    const url = new URL(input);
    const [, , , kind, id, action] = url.pathname.split('/');
    if (url.host === 'api.mux.com') {
      assert.ok(id, 'Mux is never asked for everything it has');
      if (init.method !== 'GET') world.changes.push(`${init.method} ${id}`);
      if (kind === 'assets') return world.videos.delete(id) ? new Response(null, { status: 204 }) : json({ error: { type: 'not_found' } }, 404);
      if (id === world.brokenUpload) return json({ error: { type: 'down' } }, 500);
      const videoId = world.uploads[id];
      return action || !videoId ? json(uploadWaiting) : json({ data: { ...uploadDone.data, asset_id: videoId } });
    }
    assert.equal(url.origin, new URL(world.env.EXPO_PUBLIC_SUPABASE_URL!).origin);
    if (kind === 'rpc') {
      const { for_real: forReal } = JSON.parse(String(init.body)) as { for_real: boolean };
      const { old } = world;
      if (forReal && old.length > 0) {
        world.changes.push('delete old-clip');
        world.old = [];
        world.files.push({ id: 'file-1', video_upload_id: 'up-old', video_asset_id: null, listed_at: new Date().toISOString() });
      }
      return json(old);
    }
    if (init.method !== 'GET') world.changes.push(`${init.method} ${kind}`);
    if (kind === 'clips') {
      const found = world.clips.filter((clip) => [...url.searchParams].every(([name, test]) => {
        if (['select', 'order', 'limit'].includes(name)) return true;
        if (test === 'is.null') return clip[name] === null;
        if (test === 'not.is.null') return clip[name] !== null;
        if (test.startsWith('neq.')) return clip[name] !== test.slice(4);
        assert.match(test, /^eq\./);
        return clip[name] === test.slice(3);
      }));
      if (init.method === 'PATCH') for (const clip of found) Object.assign(clip, JSON.parse(String(init.body)));
      const columns = url.searchParams.get('select')!.split(',');
      return json(found.map((clip) => Object.fromEntries(columns.map((column) => [column, clip[column]]))));
    }
    assert.equal(kind, 'files_to_delete');
    if (init.method === 'GET') return json(world.files);
    const gone = url.searchParams.get('id')!.replace('eq.', '');
    world.files = world.files.filter((file) => file.id !== gone);
    return json([]);
  });
  return world;
}

test('by default it changes nothing', async (t) => {
  const world = setUp(t);
  await world.run();
  assert.deepEqual(world.changes, []);
  assert.match(world.log.join('\n'), /old-clip.*would be deleted[\s\S]*long-clip.*would be deleted[\s\S]*short-clip.*would be deleted[\s\S]*Add --delete/);
});

test('--delete finishes everything, and a second run finds nothing', async (t) => {
  const world = setUp(t);
  await world.run('--delete');
  assert.deepEqual(world.changes, ['delete old-clip', 'DELETE long', 'PATCH clips', 'DELETE short', 'PATCH clips', 'DELETE old', 'DELETE files_to_delete']);
  assert.deepEqual([...world.videos], ['upload', 'unseen', 'live', 'not-ours'], 'a video our database does not know is left alone');
  world.changes = [];
  world.log = [];
  await world.run('--delete');
  assert.deepEqual(world.changes, []);
  assert.deepEqual(world.log, ['Nothing to clean up.']);
});

test('one file that fails stays listed and doesn\'t stop the others', async (t) => {
  const world = setUp(t);
  world.brokenUpload = 'up-long';
  await assert.rejects(world.run('--delete'), /1 could not be finished/);
  assert.ok(!world.videos.has('old'));
  assert.ok(world.videos.has('long'));
  assert.equal(world.clips[0].video_asset_id, 'long');
  assert.equal(world.clips[1].video_asset_id, null);
  assert.ok(!/db-key|mux-key/.test(world.log.join()));
});

test('an upload that never arrived stays listed until its link has ended', async (t) => {
  const world = setUp(t);
  Object.assign(world, { old: [], clips: [] });
  const file = { id: 'file-2', video_upload_id: 'up-open', video_asset_id: null };
  world.files = [{ ...file, listed_at: new Date().toISOString() }];
  await world.run('--delete');
  assert.equal(world.files.length, 1);
  world.files = [{ ...file, listed_at: '2026-12-01T00:00:00Z' }];
  await world.run('--delete');
  assert.equal(world.files.length, 0);
});

test('the real project has to be asked for', async (t) => {
  const world = setUp(t);
  await assert.rejects(world.run('--delete', '--real'), /leave out --real/);
  world.env.EXPO_PUBLIC_SUPABASE_URL = 'https://example.com';
  await assert.rejects(world.run('--delete'), /The real one needs --real/);
  await assert.rejects(world.run('--all'), /Use it like this/);
  assert.deepEqual(world.changes, []);
  await world.run('--real');
});

test('a short that a person rejected loses its video and nothing else', async (t) => {
  const world = setUp(t);
  const before = structuredClone(world.clips);
  await world.run('--delete');
  assert.ok(!world.videos.has('short'));
  // Only the two clips whose videos went are changed. The license is in a table this never touches.
  const after = before.map((clip, i) => (i < 2 ? { ...clip, video_asset_id: null, video_playback_id: null } : clip));
  assert.deepEqual(world.clips, after);
});
