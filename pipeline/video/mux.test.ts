import assert from 'node:assert/strict';
import { createHmac, createVerify, generateKeyPairSync } from 'node:crypto';
import { test, type TestContext } from 'node:test';

import {
  checkSignature,
  createUploadLink,
  deleteVideo,
  signLinks,
} from '../../supabase/functions/_shared/mux.ts';
import uploadLink from './saved/upload-link.json' with { type: 'json' };

const token = { id: 'sample-id', secret: 'sample-secret' };
const now = new Date('2026-12-29T12:00:00Z');
const seconds = now.getTime() / 1000;

/** Stands in for Mux, and keeps what it was asked. */
function fakeMux(t: TestContext, status: number, body?: object) {
  const calls: { url: string; init: RequestInit }[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(body && JSON.stringify(body), { status });
  });
  return calls;
}

function signature(text: string, time = seconds, secret = 'secret') {
  return `t=${time},v1=${createHmac('sha256', secret).update(`${time}.${text}`).digest('hex')}`;
}

test('an upload link makes a private video in basic quality', async (t) => {
  const calls = fakeMux(t, 201, uploadLink);
  assert.deepEqual(await createUploadLink(token), {
    uploadId: 'sample-upload',
    url: 'https://example.com/sample-upload-link',
  });
  assert.equal(calls[0].url, 'https://api.mux.com/video/v1/uploads');
  assert.equal(calls[0].init.method, 'POST');
  assert.deepEqual(JSON.parse(String(calls[0].init.body)).new_asset_settings, {
    playback_policies: ['signed'],
    video_quality: 'basic',
  });
});

test('says so when Mux refuses, without repeating the keys', async (t) => {
  fakeMux(t, 401, { error: { type: 'unauthorized' } });
  await assert.rejects(createUploadLink(token), { message: 'Mux did not make an upload link: 401, unauthorized' });
});

test('deletes a video, and one already gone counts as deleted', async (t) => {
  const calls = fakeMux(t, 204);
  await deleteVideo(token, 'sample-asset');
  assert.equal(calls[0].url, 'https://api.mux.com/video/v1/assets/sample-asset');
  assert.equal(calls[0].init.method, 'DELETE');
  t.mock.restoreAll();
  fakeMux(t, 404);
  await deleteVideo(token, 'sample-asset');
  t.mock.restoreAll();
  fakeMux(t, 500);
  await assert.rejects(deleteVideo(token, 'sample-asset'));
});

test('signed links carry the right claims and end after an hour', () => {
  // Mux gives its keys in this older format.
  const { privateKey, publicKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs1', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  });
  const key = { id: 'sample-key', privateKey: Buffer.from(privateKey).toString('base64') };
  const links = signLinks(key, 'sample-playback', 2.5, now);

  const read = (link: string) => {
    const url = new URL(link);
    assert.deepEqual([...url.searchParams.keys()], ['token']);
    const [header, claims, signed] = url.searchParams.get('token')!.split('.');
    assert.ok(createVerify('RSA-SHA256').update(`${header}.${claims}`).verify(publicKey, signed, 'base64url'));
    const parse = (part: string) => JSON.parse(Buffer.from(part, 'base64url').toString());
    assert.deepEqual(parse(header), { alg: 'RS256', typ: 'JWT', kid: 'sample-key' });
    return { address: url.origin + url.pathname, claims: parse(claims) };
  };
  const exp = seconds + 3600;
  assert.deepEqual(read(links.video), {
    address: 'https://stream.mux.com/sample-playback.m3u8',
    claims: { sub: 'sample-playback', aud: 'v', exp },
  });
  assert.deepEqual(read(links.picture), {
    address: 'https://image.mux.com/sample-playback/thumbnail.jpg',
    claims: { sub: 'sample-playback', aud: 't', exp, time: 2.5 },
  });
});

test('accepts a message Mux signed', () => {
  assert.equal(checkSignature('{}', signature('{}'), 'secret', now), true);
  assert.equal(checkSignature('{}', signature('{}', seconds - 299), 'secret', now), true);
});

test('refuses a bad signature', () => {
  const good = signature('{}');
  for (const header of [null, '', 'v1=', `t=${seconds}`, `t=${seconds},v1=`, `t=${seconds},v1=zz`, good.slice(0, -2)]) {
    assert.equal(checkSignature('{}', header, 'secret', now), false, String(header));
  }
  assert.equal(checkSignature('{}', signature('{}', seconds, 'other secret'), 'secret', now), false);
  assert.equal(checkSignature('{ }', good, 'secret', now), false, 'the raw text was changed');
  assert.equal(checkSignature('{}', good.replace(/t=\d+/, `t=${seconds + 1}`), 'secret', now), false);
});

test('refuses an old signature, and one from the future', () => {
  assert.equal(checkSignature('{}', signature('{}', seconds - 301), 'secret', now), false);
  assert.equal(checkSignature('{}', signature('{}', seconds + 301), 'secret', now), false);
});
