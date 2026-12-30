import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';

import { deleteFile } from '../../supabase/functions/_shared/delete-file.ts';
import { deleteUpload, type Deletions } from '../../supabase/functions/_shared/delete-upload.ts';
import tooLate from './saved/upload-cancel-too-late.json' with { type: 'json' };
import uploadDone from './saved/upload-done.json' with { type: 'json' };
import uploadWaiting from './saved/upload-waiting.json' with { type: 'json' };

const token = { id: 'sample-id', secret: 'sample-secret' };
const CLIP = '00000000-0000-4000-8000-000000000001';
const now = new Date('2026-12-30T12:00:00Z');
const minutesAgo = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();
const ended = { data: { ...uploadWaiting.data, status: 'timed_out' } };
const arrived = { video_upload_id: 'sample-upload', video_asset_id: null, listed_at: minutesAgo(0) };
const unknown = { error: { type: 'not_found' } };

/** Stands in for Mux. Each request takes the next answer and is noted down. */
function fakeMux(t: TestContext, ...answers: [status: number, body?: object][]) {
  const steps: string[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    steps.push(`${init.method} ${url.replace('https://api.mux.com/video/v1/', '')}`);
    const [status, body] = answers.shift() ?? assert.fail(`Mux was not expected to be asked: ${steps.at(-1)}`);
    return new Response(body && JSON.stringify(body), { status });
  });
  return steps;
}

test('a file that arrived is deleted, also when only its upload is known', async (t) => {
  const steps = fakeMux(t, [200, uploadDone], [204]);
  assert.equal(await deleteFile(token, arrived, now), true);
  assert.deepEqual(steps, ['GET uploads/sample-upload', `DELETE assets/${uploadDone.data.asset_id}`]);
});

test('a video that is already gone counts as deleted', async (t) => {
  fakeMux(t, [200, uploadDone], [404, unknown]);
  assert.equal(await deleteFile(token, { ...arrived, video_asset_id: 'sample-asset' }, now), true);
});

test('an upload Mux does not know is never taken as deleted, because the key can be for another account', async (t) => {
  const steps = fakeMux(t, [404, unknown]);
  await assert.rejects(deleteFile(token, { ...arrived, video_asset_id: 'sample-asset' }, now), /404/);
  assert.equal(steps.length, 1);
});

test('an open upload link is ended, and only forgotten once it has run out', async (t) => {
  const steps = fakeMux(t, [200, uploadWaiting], [200, uploadWaiting], [200, ended], [200, ended]);
  assert.equal(await deleteFile(token, arrived, now), false);
  assert.deepEqual(steps, ['GET uploads/sample-upload', 'PUT uploads/sample-upload/cancel']);
  assert.equal(await deleteFile(token, { ...arrived, listed_at: minutesAgo(59) }, now), false);
  assert.equal(await deleteFile(token, { ...arrived, listed_at: minutesAgo(61) }, now), true);
});

test('a file that arrives just before its link is ended is deleted', async (t) => {
  const steps = fakeMux(t, [200, uploadWaiting], [400, tooLate], [200, uploadDone], [204]);
  assert.equal(await deleteFile(token, arrived, now), true);
  assert.match(steps[3], /^DELETE assets/);
});

/** Stands in for the database. */
function setUp(t: TestContext, over: Partial<Deletions> = {}) {
  const steps: string[] = [];
  t.mock.method(console, 'error', (...words: unknown[]) => steps.push(`log ${words.join(' ')}`));
  const deletions: Deletions = {
    whoIsAsking: async () => 'me',
    remove: async (person, clip) => {
      steps.push(`remove ${person} ${clip}`);
      return [{ id: 'file', ...arrived, listed_at: new Date().toISOString() }];
    },
    finish: async (id) => void steps.push(`finish ${id}`),
    ...over,
  };
  const ask = (body: unknown = { clipId: CLIP }, waitMs?: number) =>
    deleteUpload(typeof body === 'string' ? body : JSON.stringify(body), deletions, token, waitMs);
  return { steps, ask };
}
const done = { status: 200, body: { deleted: true } };

test('deletes the clip, then its file, then takes the file off the list', async (t) => {
  const { steps, ask } = setUp(t);
  fakeMux(t, [200, uploadDone], [204]);
  assert.deepEqual(await ask(), done);
  assert.deepEqual(steps, [`remove me ${CLIP}`, 'finish file']);
});

test('one still uploading has its link ended, and stays on the list', async (t) => {
  const { steps, ask } = setUp(t);
  const mux = fakeMux(t, [200, uploadWaiting], [200, uploadWaiting]);
  assert.deepEqual(await ask(), done);
  assert.match(mux[1], /cancel$/);
  assert.ok(!steps.includes('finish file'));
});

test('when Mux fails or is slow, the clip still counts as deleted and the file stays on the list', async (t) => {
  const down = setUp(t);
  fakeMux(t, [500, { error: { type: 'down' } }]);
  assert.deepEqual(await down.ask(), done);
  assert.ok(!down.steps.includes('finish file'));
  assert.ok(!down.steps.join().includes('sample-'), 'no ID or key is logged');
  t.mock.restoreAll();

  const slow = setUp(t);
  t.mock.method(globalThis, 'fetch', () => new Promise(() => {}));
  assert.deepEqual(await slow.ask(undefined, 10), done);
  assert.ok(!slow.steps.includes('finish file'));
});

test('someone else\'s clip, no clip and a second try get one answer, and Mux is not asked', async (t) => {
  const { ask } = setUp(t, { remove: async () => null });
  const mux = fakeMux(t);
  assert.deepEqual(await ask(), { status: 404, body: { error: 'not found' } });
  assert.deepEqual(mux, []);
});

test('a clip kept as evidence looks deleted, and its file stays', async (t) => {
  const { ask } = setUp(t, { remove: async () => [] });
  const mux = fakeMux(t);
  assert.deepEqual(await ask(), done);
  assert.deepEqual(mux, []);
});

test('signed out, a bad request or a failing database deletes nothing at Mux', async (t) => {
  const mux = fakeMux(t);
  assert.equal((await setUp(t, { whoIsAsking: async () => null }).ask()).status, 401);
  const { steps, ask } = setUp(t);
  for (const body of ['not JSON', 'null', {}, { clipId: 5 }, { clipId: 'x' }]) assert.equal((await ask(body)).status, 400);
  assert.deepEqual(steps, []);
  const broken = setUp(t, { remove: async () => { throw new Error('Could not delete the clip: 500'); } });
  assert.equal((await broken.ask()).status, 500);
  assert.deepEqual(mux, []);
});
