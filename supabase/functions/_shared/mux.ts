// Everything that talks to Mux, our video host. Nothing else calls it, so it can be swapped in one
// place. It runs on Deno and on Node, and never reads a key itself: the caller passes them in.

import { Buffer } from 'node:buffer';
import { createHmac, createPrivateKey, sign, timingSafeEqual } from 'node:crypto';

const api = 'https://api.mux.com/video/v1';
const maxWaitMs = 10_000;
/** How far a message's time may be from ours. Mux's own code uses the same five minutes. */
const maxAgeSeconds = 5 * 60;
/** Longer than any clip, so a link never ends while its clip is playing. */
export const linkSeconds = 60 * 60;

/** MUX_TOKEN_ID and MUX_TOKEN_SECRET */
export type MuxToken = { id: string; secret: string };
/** MUX_SIGNING_KEY and MUX_PRIVATE_KEY, as Mux gives them: the private key is a PEM file in base64 */
export type MuxSigningKey = { id: string; privateKey: string };

/** A one-time link the video file is sent to. The clip it becomes is private: it needs signed links. */
export async function createUploadLink(token: MuxToken): Promise<{ uploadId: string; url: string }> {
  const answer = await call(token, 'POST', '/uploads', {
    // Only browsers look at this, and the app and the shorts builder are not browsers.
    cors_origin: '*',
    new_asset_settings: { playback_policies: ['signed'], video_quality: 'basic' },
  });
  if (!answer.ok) throw await problem('make an upload link', answer);
  const { data } = (await answer.json()) as { data: { id: string; url: string } };
  return { uploadId: data.id, url: data.url };
}

/** Whether Mux has the file for an upload link yet. `videoId` is null until it does. */
export async function findUpload(token: MuxToken, uploadId: string): Promise<{ isWaiting: boolean; videoId: string | null }> {
  const answer = await call(token, 'GET', `/uploads/${encodeURIComponent(uploadId)}`);
  if (!answer.ok) throw await problem('find an upload', answer);
  const { data } = (await answer.json()) as { data: { status: string; asset_id?: string } };
  return { isWaiting: data.status === 'waiting', videoId: data.asset_id ?? null };
}

/** Ends an upload link, so nothing sent to it becomes a video. False if Mux already has the file. */
export async function cancelUpload(token: MuxToken, uploadId: string): Promise<boolean> {
  const answer = await call(token, 'PUT', `/uploads/${encodeURIComponent(uploadId)}/cancel`);
  if (answer.ok) return true;
  // Mux's documentation says 403 for this, but it answers 400.
  if (answer.status === 400 || answer.status === 403) return false;
  throw await problem('cancel an upload', answer);
}

/** How far Mux is with a video it has the file of. */
export async function videoStatus(token: MuxToken, assetId: string): Promise<'preparing' | 'ready' | 'errored'> {
  const answer = await call(token, 'GET', `/assets/${encodeURIComponent(assetId)}`);
  if (!answer.ok) throw await problem('find a video', answer);
  const { data } = (await answer.json()) as { data: { status: 'preparing' | 'ready' | 'errored' } };
  return data.status;
}

/** Deletes a video. One that is already gone counts as deleted. */
export async function deleteVideo(token: MuxToken, assetId: string): Promise<void> {
  const answer = await call(token, 'DELETE', `/assets/${encodeURIComponent(assetId)}`);
  if (!answer.ok && answer.status !== 404) throw await problem('delete a video', answer);
}

/** Links to a clip's video and cover picture that stop working after an hour. */
export function signLinks(
  key: MuxSigningKey,
  playbackId: string,
  coverSecond: number | null = null,
  now = new Date(),
): { video: string; picture: string } {
  const expires = Math.floor(now.getTime() / 1000) + linkSeconds;
  const video = signToken(key, { sub: playbackId, aud: 'v', exp: expires });
  return {
    video: `https://stream.mux.com/${playbackId}.m3u8?token=${video}`,
    picture: signPicture(key, playbackId, coverSecond, now),
  };
}

/** Only the picture, for lists: signing takes processor time, and a function gets little of it. */
export function signPicture(key: MuxSigningKey, playbackId: string, coverSecond: number | null = null, now = new Date()): string {
  const expires = Math.floor(now.getTime() / 1000) + linkSeconds;
  // Mux refuses a signed link with the second in the address, so it goes inside the token.
  const picture = signToken(key, { sub: playbackId, aud: 't', exp: expires, time: coverSecond ?? 0 });
  return `https://image.mux.com/${playbackId}/thumbnail.jpg?token=${picture}`;
}

/** Whether Mux sent this text, and sent it recently. `text` has to be the body exactly as it arrived. */
export function checkSignature(text: string, header: string | null, secret: string, now = new Date()): boolean {
  const parts = (header ?? '').split(',').map((part) => part.trim().split('='));
  const time = parts.find(([name]) => name === 't')?.[1] ?? '';
  if (!/^\d+$/.test(time)) return false;
  if (Math.abs(now.getTime() / 1000 - Number(time)) > maxAgeSeconds) return false;

  const expected = createHmac('sha256', secret).update(`${time}.${text}`).digest();
  return parts.some(([name, value]) => {
    const given = Buffer.from(name === 'v1' ? (value ?? '') : '', 'hex');
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
}

function signToken(key: MuxSigningKey, claims: Record<string, string | number>): string {
  const encode = (part: object) => Buffer.from(JSON.stringify(part)).toString('base64url');
  const text = `${encode({ alg: 'RS256', typ: 'JWT', kid: key.id })}.${encode(claims)}`;
  const privateKey = createPrivateKey(Buffer.from(key.privateKey, 'base64').toString());
  return `${text}.${sign('RSA-SHA256', Buffer.from(text), privateKey).toString('base64url')}`;
}

function call(token: MuxToken, method: string, path: string, body?: object): Promise<Response> {
  return fetch(api + path, {
    method,
    headers: {
      Authorization: `Basic ${Buffer.from(`${token.id}:${token.secret}`).toString('base64')}`,
      ...(body && { 'Content-Type': 'application/json' }),
    },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(maxWaitMs),
  });
}

async function problem(what: string, answer: Response): Promise<Error> {
  const body = (await answer.json().catch(() => null)) as { error?: { type?: string } } | null;
  const reason = body?.error?.type ?? 'no reason given';
  return new Error(`Mux did not ${what}: ${answer.status}, ${reason}`);
}
