import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { test, type TestContext } from 'node:test';

import { linkSeconds } from '../../supabase/functions/_shared/mux.ts';
import { reviewClip, type ReviewQueue, type Reviews } from '../../supabase/functions/_shared/review-clip.ts';

const { privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs1', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
});
const key = { id: 'sample-key', privateKey: Buffer.from(privateKey).toString('base64') };
const now = new Date('2026-12-31T12:00:00Z');
const CLIP = '00000000-0000-4000-8000-000000000001';
const PLACE = '00000000-0000-4000-8000-000000000002';
const approve = { action: 'approve', clipId: CLIP, showsNightlife: false };
const notAllowed = { status: 403, body: { error: 'not allowed' } };

type Result = Awaited<ReturnType<Reviews['call']>>;

/** Stands in for the database, and notes down what it was asked after the check of the reviewer. */
function setUp(t: TestContext, result: Partial<Result> = {}, person: string | null = 'me', isReviewer = true) {
  const calls: [name: string, values: object][] = [];
  const logged: string[] = [];
  t.mock.method(console, 'error', (...words: unknown[]) => logged.push(words.join(' ')));
  const reviews: Reviews = {
    whoIsAsking: async () => person,
    call: async (name, values) => {
      if (name === 'is_reviewer') return { data: isReviewer && values.person === 'me', error: null };
      calls.push([name, values]);
      return { data: null, error: null, ...result };
    },
  };
  const ask = (body: unknown) => reviewClip(typeof body === 'string' ? body : JSON.stringify(body), reviews, key, now);
  return { ask, calls, logged };
}

const bad = [
  '', 'not JSON', 'null', '5', '[]', {}, { action: 'publish', clipId: CLIP }, { action: 'toString', clipId: CLIP },
  { action: 'list', skip: -1 }, { action: 'list', skip: 1.5 }, { action: 'list', skip: '1' }, { action: 'list', skip: 1e12 },
  { ...approve, clipId: 'x' }, { ...approve, showsNightlife: undefined }, { ...approve, showsNightlife: 'no' }, { ...approve, caption: 5 },
  { ...approve, removePlaces: PLACE }, { ...approve, removePlaces: ['x'] }, { ...approve, removePlaces: null },
  { action: 'reject', clipId: CLIP }, { action: 'take-down', clipId: CLIP, reason: 5 }, { action: 'reject', reason: 'Too dark' },
];
const good = [{ action: 'list' }, approve, { action: 'reject', clipId: CLIP, reason: 'x' }, { action: 'take-down', clipId: CLIP, reason: 'x' }];

test('a stranger and someone signed out get one answer to every request, and nothing is done', async (t) => {
  for (const [person, isReviewer] of [['stranger', false], [null, true]] as const) {
    const { ask, calls } = setUp(t, {}, person, isReviewer);
    for (const body of [...bad, ...good]) assert.deepEqual(await ask(body), notAllowed, JSON.stringify(body));
    assert.deepEqual(calls, []);
  }
});

test('a reviewer who sends something that makes no sense changes nothing', async (t) => {
  const { ask, calls } = setUp(t);
  for (const body of bad) assert.deepEqual(await ask(body), { status: 400, body: { error: 'bad request' } }, JSON.stringify(body));
  assert.deepEqual(calls, []);
});

test('each action runs its own database function as the person signed in, whoever the request names', async (t) => {
  const { ask, calls } = setUp(t);
  for (const body of [
    { ...approve, person: 'someone else' },
    { ...approve, showsNightlife: true, caption: 'Hello', removePlaces: [PLACE] },
    { action: 'reject', clipId: CLIP, reason: 'Too dark' },
    { action: 'take-down', clipId: CLIP, reason: 'A scam' },
  ]) {
    assert.deepEqual(await ask(body), { status: 200, body: { done: true } });
  }
  assert.deepEqual(calls, [
    ['approve_clip', { person: 'me', clip_id: CLIP, shows_nightlife: false, caption: null, remove_places: [] }],
    ['approve_clip', { person: 'me', clip_id: CLIP, shows_nightlife: true, caption: 'Hello', remove_places: [PLACE] }],
    ['reject_clip', { person: 'me', clip_id: CLIP, reason: 'Too dark' }],
    ['take_down_clip', { person: 'me', clip_id: CLIP, reason: 'A scam' }],
  ]);
});

test('the queue has links that end after an hour, and never the ID of a video', async (t) => {
  const clip = { id: CLIP, caption: 'Hi', uploader: 'ana' };
  const { ask, calls } = setUp(t, {
    data: { count: 30, clips: [{ ...clip, playbackId: 'video-1', coverSecond: 2.5 }, { ...clip, playbackId: null, coverSecond: null }] },
  });
  const { status, body } = await ask({ action: 'list', skip: 20 });
  assert.equal(status, 200);
  assert.deepEqual(calls, [['get_review_queue', { person: 'me', skip: 20 }]]);
  const { count, clips, secondsLeft } = body as ReviewQueue;
  assert.equal(count, 30);
  assert.equal(secondsLeft, 3600);
  assert.equal(linkSeconds, 3600);
  const { links, ...rest } = clips[0];
  assert.deepEqual(rest, clip);
  const claims = (link: string) =>
    JSON.parse(Buffer.from(new URL(link).searchParams.get('token')!.split('.')[1], 'base64url').toString());
  const end = now.getTime() / 1000 + 3600;
  assert.deepEqual(claims(links!.video), { sub: 'video-1', aud: 'v', exp: end });
  assert.deepEqual(claims(links!.picture), { sub: 'video-1', aud: 't', exp: end, time: 2.5 });
  assert.deepEqual(clips[1], { ...clip, links: null });
});

test('what the database refuses comes back in its words', async (t) => {
  for (const [code, message, status] of [
    ['42501', 'not allowed', 403],
    ['P0002', 'not found', 404],
    ['55000', 'not in review', 409],
    ['55000', 'not live', 409],
    ['55000', 'no real license', 409],
    ['22023', 'names a nightlife place', 400],
    ['22023', 'place is not on this clip', 400],
  ] as const) {
    assert.deepEqual(await setUp(t, { error: { code, message } }).ask(approve), { status, body: { error: message } });
  }
});

test('any other problem is logged by its code only, and tells the reviewer nothing', async (t) => {
  for (const message of ['permission denied for table users', 'toString']) {
    const { ask, logged } = setUp(t, { error: { code: '42501', message } });
    assert.deepEqual(await ask(approve), { status: 500, body: { error: 'failed' } });
    assert.match(logged[0], /42501/);
    assert.ok(!logged[0].includes(message));
  }
});
