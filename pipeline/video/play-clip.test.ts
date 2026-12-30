import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { test } from 'node:test';

import { linkSeconds } from '../../supabase/functions/_shared/mux.ts';
import { maxClips, type PlayableClip, playClip, type Reader } from '../../supabase/functions/_shared/play-clip.ts';
import type { ClipStatus } from '../../supabase/functions/_shared/video-webhook.ts';

const longestClipSeconds = 90;
const { privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs1', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
});
const key = { id: 'sample-key', privateKey: Buffer.from(privateKey).toString('base64') };
const now = new Date('2026-12-29T12:00:00Z');

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const clip = (n: number, status: ClipStatus = 'live', playbackId: string | null = `video-${n}`): PlayableClip => ({
  id: id(n),
  status,
  video_playback_id: playbackId,
  cover_second: null,
});

/** Stands in for the database. `clips` are the ones its rules let this person read. */
const reader = (...clips: PlayableClip[]): Reader => ({
  isSignedIn: async () => true,
  findClips: async (ids) => clips.filter((found) => ids.includes(found.id)),
});
const ask = (body: unknown, from: Reader) => playClip(JSON.stringify(body), from, key, now);
const claims = (link: string) =>
  JSON.parse(Buffer.from(new URL(link).searchParams.get('token')!.split('.')[1], 'base64url').toString());

const notFound = { status: 404, body: { error: 'not found' } };

test('nobody gets links without signing in, and no clip is read', async () => {
  const signedOut: Reader = { isSignedIn: async () => false, findClips: () => assert.fail('the clips were read') };
  assert.deepEqual(await ask({ clipId: id(1) }, signedOut), { status: 401, body: { error: 'signed out' } });
  assert.equal((await ask({ clipIds: [id(1)] }, signedOut)).status, 401);
});

test('one clip gets a video and a picture that end, but not before the clip does', async () => {
  const { status, body } = await ask({ clipId: id(1) }, reader({ ...clip(1), cover_second: 2.5 }));
  assert.equal(status, 200);
  const { video, picture, secondsLeft } = body as { video: string; picture: string; secondsLeft: number };
  const end = now.getTime() / 1000 + linkSeconds;
  assert.deepEqual(claims(video), { sub: 'video-1', aud: 'v', exp: end });
  assert.deepEqual(claims(picture), { sub: 'video-1', aud: 't', exp: end, time: 2.5 });
  assert.equal(secondsLeft, linkSeconds);
  assert.ok(linkSeconds > longestClipSeconds);
});

test('a clip plays while it waits for review and once it is live', async () => {
  for (const status of ['processing', 'in-review', 'team-only', 'live'] as const) {
    assert.equal((await ask({ clipId: id(1) }, reader(clip(1, status)))).status, 200, status);
  }
});

test('a removed clip, a rejected one, one with no video, a hidden one and a missing one all get the same answer', async () => {
  for (const status of ['removed', 'rejected'] as const) {
    assert.deepEqual(await ask({ clipId: id(1) }, reader(clip(1, status))), notFound, status);
  }
  for (const status of ['uploading', 'processing'] as const) {
    assert.deepEqual(await ask({ clipId: id(1) }, reader(clip(1, status, null))), notFound, status);
  }
  // The database gives no row for either of these, so there is nothing to tell them apart.
  assert.deepEqual(await ask({ clipId: id(1) }, reader()), notFound);
  assert.deepEqual(await ask({ clipId: 'not-an-id' }, reader()), notFound);
});

test('a list gets pictures only, and leaves out the clips that get no links', async () => {
  const from = reader(clip(1), clip(2, 'removed'), clip(3, 'rejected'), clip(4, 'processing', null), clip(5));
  const { status, body } = await ask({ clipIds: [1, 2, 3, 4, 5, 6].map(id).concat('not-an-id') }, from);
  assert.equal(status, 200);
  const { pictures, ...rest } = body as { pictures: Record<string, string> };
  assert.deepEqual(rest, { secondsLeft: linkSeconds });
  assert.deepEqual(Object.keys(pictures), [id(1), id(5)]);
  assert.equal(claims(pictures[id(5)]).aud, 't');
});

test('a list can hold 100 clips and no more', async () => {
  const ids = (count: number) => Array.from({ length: count }, (_, n) => id(n));
  assert.equal(maxClips, 100);
  assert.equal((await ask({ clipIds: ids(100) }, reader(clip(1)))).status, 200);
  assert.equal((await ask({ clipIds: ids(101) }, reader(clip(1)))).status, 400);
});

test('refuses a request that makes no sense', async () => {
  for (const body of [null, {}, { clipId: 1 }, { clipIds: [] }, { clipIds: [1] }, { clipIds: id(1) }]) {
    assert.equal((await ask(body, reader(clip(1)))).status, 400);
  }
  assert.equal((await playClip('not json', reader(), key, now)).status, 400);
});

test('says only that it failed when the database does', async (t) => {
  t.mock.method(console, 'error', () => {});
  const broken: Reader = { isSignedIn: async () => true, findClips: () => Promise.reject(new Error('sample')) };
  assert.deepEqual(await ask({ clipId: id(1) }, broken), { status: 500, body: { error: 'failed' } });
});
