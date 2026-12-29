// Which links someone gets for the clips they ask for. The database decides which clips they may see.
// This only holds back the ones that must not play, such as their own removed clips.

import { type MuxSigningKey, linkSeconds, signLinks, signPicture } from './mux.ts';
import type { ClipStatus } from './video-webhook.ts';

/** The same as `readClips` in the app. */
export const maxClips = 100;

export type PlayableClip = { id: string; status: ClipStatus; video_playback_id: string | null; cover_second: number | null };
export type Answer = { status: number; body: object };

/** The database as the person asking sees it. */
export type Reader = {
  isSignedIn(): Promise<boolean>;
  findClips(clipIds: string[]): Promise<PlayableClip[]>;
};

// A list of what may play, so a status added later gives no links until someone decides it should.
const playable: ClipStatus[] = ['processing', 'in-review', 'team-only', 'live'];
const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** `text` is the request's body: `{ clipId }` for one video, or `{ clipIds }` for a list's pictures. */
export async function playClip(text: string, reader: Reader, key: MuxSigningKey, now = new Date()): Promise<Answer> {
  try {
    if (!(await reader.isSignedIn())) return refuse(401, 'signed out');

    const wanted = readWanted(text);
    if (!wanted) return refuse(400, 'bad request');

    // Anything that is not an ID can't be a clip, and the database would refuse the whole question.
    const ids = wanted.clipIds.filter((id) => uuid.test(id));
    const clips = ids.length > 0 ? await reader.findClips(ids) : [];
    const shown = clips.flatMap(({ id, status, video_playback_id: playbackId, cover_second: coverSecond }) =>
      playbackId && playable.includes(status) ? [{ id, playbackId, coverSecond }] : [],
    );

    if (wanted.isList) {
      const pictures = Object.fromEntries(
        shown.map(({ id, playbackId, coverSecond }) => [id, signPicture(key, playbackId, coverSecond, now)]),
      );
      return { status: 200, body: { pictures, secondsLeft: linkSeconds } };
    }
    // The same for a clip that doesn't exist, so nobody learns that a hidden one does.
    if (!shown[0]) return refuse(404, 'not found');
    const links = signLinks(key, shown[0].playbackId, shown[0].coverSecond, now);
    return { status: 200, body: { ...links, secondsLeft: linkSeconds } };
  } catch (error) {
    console.error('Could not make links', error instanceof Error ? error.message : 'unknown');
    return refuse(500, 'failed');
  }
}

function readWanted(text: string): { clipIds: string[]; isList: boolean } | null {
  let body: { clipId?: unknown; clipIds?: unknown } | null;
  try {
    body = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof body?.clipId === 'string') return { clipIds: [body.clipId], isList: false };
  const ids = body?.clipIds;
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > maxClips) return null;
  return ids.every((id) => typeof id === 'string') ? { clipIds: ids, isList: true } : null;
}

function refuse(status: number, error: string): Answer {
  return { status, body: { error } };
}
