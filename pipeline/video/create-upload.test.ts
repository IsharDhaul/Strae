import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';

import { createUpload, type Refusal, type Uploads } from '../../supabase/functions/_shared/create-upload.ts';
import uploadLink from './saved/upload-link.json' with { type: 'json' };

const token = { id: 'sample-id', secret: 'sample-secret' };

/** Stands in for Mux and the database, and keeps the order things happened in. */
function setUp(t: TestContext, { person = 'me' as string | null, refusal = null as Refusal | null, start = {} as Partial<Uploads>, muxStatus = 201 } = {}) {
  const steps: string[] = [];
  t.mock.method(console, 'error', (...words: unknown[]) => steps.push(`log ${words.join(' ')}`));
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    steps.push(url.endsWith('/cancel') ? 'cancel' : 'link');
    return new Response(JSON.stringify(muxStatus === 201 ? uploadLink : { error: { type: 'down' } }), { status: muxStatus });
  });
  const uploads: Uploads = {
    whoIsAsking: async () => person,
    check: async () => refusal,
    start: async (personId, uploadId, seconds) => {
      steps.push(`save ${personId} ${uploadId} ${seconds}`);
      return { clipId: 'clip' };
    },
    ...start,
  };
  return { steps, ask: (body: unknown = { seconds: 20 }) => createUpload(typeof body === 'string' ? body : JSON.stringify(body), uploads, token) };
}

test('the clip is saved with its upload ID before the link is handed out', async (t) => {
  const { steps, ask } = setUp(t);
  assert.deepEqual(await ask(), { status: 200, body: { clipId: 'clip', url: 'https://example.com/sample-upload-link' } });
  assert.deepEqual(steps, ['link', 'save me sample-upload 20']);
});

test('signed out, nothing is made', async (t) => {
  const { steps, ask } = setUp(t, { person: null });
  assert.equal((await ask()).status, 401);
  assert.deepEqual(steps, []);
});

test('only 5 to 90 seconds', async (t) => {
  const { steps, ask } = setUp(t);
  for (const body of [{ seconds: 4.999 }, { seconds: 90.001 }, { seconds: -5 }, { seconds: '20' }, { seconds: null }, {}, 'null', 'not JSON']) {
    assert.equal((await ask(body)).status, 400);
  }
  assert.deepEqual(steps, []);
  for (const seconds of [5, 90]) assert.equal((await ask({ seconds })).status, 200);
});

test('someone who may not upload costs no request to Mux', async (t) => {
  for (const [refusal, status] of [['not allowed', 403], ['terms not accepted', 403], ['too many tries', 429]] as const) {
    const { steps, ask } = setUp(t, { refusal });
    assert.deepEqual(await ask(), { status, body: { error: refusal } });
    assert.deepEqual(steps, []);
    t.mock.restoreAll();
  }
});

test('when the clip is not saved, the link is ended and never handed out', async (t) => {
  const late = setUp(t, { start: { start: async () => ({ refusal: 'too many tries' }) } });
  assert.deepEqual(await late.ask(), { status: 429, body: { error: 'too many tries' } });
  assert.deepEqual(late.steps, ['link', 'cancel']);
  t.mock.restoreAll();

  const broken = setUp(t, { start: { start: async () => { throw new Error('Could not save the clip: 500'); } } });
  assert.deepEqual(await broken.ask(), { status: 500, body: { error: 'failed' } });
  assert.deepEqual(broken.steps.slice(0, 2), ['link', 'cancel']);
  assert.ok(!broken.steps.join().includes('example.com'), 'the link is not logged');
});

test('when Mux is down, no clip is saved', async (t) => {
  const { steps, ask } = setUp(t, { muxStatus: 500 });
  assert.equal((await ask()).status, 500);
  assert.ok(!steps.some((step) => step.startsWith('save')));
});
