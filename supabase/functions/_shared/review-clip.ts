// What a reviewer can do with clips: list the queue, approve, reject and take down. The database makes every
// decision in one step and refuses what isn't allowed. This reads the request, words the answer and makes the links.

import { linkSeconds, type MuxSigningKey, signLinks } from './mux.ts';
import type { Answer } from './play-clip.ts';

/** A clip in the queue, as the review page gets it. */
export type QueueClip = {
  id: string;
  source: 'strae-short' | 'user-upload' | 'creator-upload';
  addedAt: string;
  caption: string;
  seconds: number | null;
  city: { name: string; country: string } | null;
  places: { id: string; name: string; kind: string; isClosed: boolean; atSecond: number }[];
  /** Null until the clip is tagged. */
  tags: Record<string, unknown> | null;
  /** Null when no license is active. */
  licenseVersion: string | null;
  /** A username. Null on our own shorts. */
  uploader: string | null;
  /**
   * `words` are the script's only, never a full list of what is on screen. A shot left out of the video is still
   * in them. The words the video template adds are not, such as the switch's lines, a ranking's numbers and the city.
   */
  short: { words: string[]; footage: { author: string; url: string; checkByEye: boolean }[]; music: string | null } | null;
  /** Null when the clip has no video. They end after `secondsLeft`. */
  links: { video: string; picture: string } | null;
};
export type ReviewQueue = { count: number; clips: QueueClip[]; secondsLeft: number };

type SavedQueue = { count: number; clips: (Omit<QueueClip, 'links'> & { playbackId: string | null; coverSecond: number | null })[] };

export type Reviews = {
  /** Null when nobody is signed in. */
  whoIsAsking(): Promise<string | null>;
  /** Runs one of our database functions. */
  call(name: string, values: Record<string, unknown>): Promise<{ data: unknown; error: { code?: string; message: string } | null }>;
};

// Only these leave the function. Any other problem is ours, and gets logged.
const refusals: Record<string, number> = {
  'not allowed': 403,
  'not found': 404,
  'not in review': 409,
  'not live': 409,
  'clip is not complete': 409,
  'no real license': 409,
  'say if it shows nightlife': 400,
  'caption needs 1 to 150 characters': 400,
  'reason needs 1 to 200 characters': 400,
  'an upload can not be changed': 400,
  'place is not on this clip': 400,
  'names a nightlife place': 400,
};

/**
 * `text` is the request's body, one of:
 * `{ action: 'list', skip? }`, `{ action: 'approve', clipId, showsNightlife, caption?, removePlaces? }`,
 * `{ action: 'reject', clipId, reason }` and `{ action: 'take-down', clipId, reason }`.
 */
export async function reviewClip(text: string, reviews: Reviews, key: MuxSigningKey, now = new Date()): Promise<Answer> {
  try {
    // First, so a stranger gets one answer whatever they send.
    const person = await reviews.whoIsAsking();
    if (!person) return refuse('not allowed');
    const reviewer = await reviews.call('is_reviewer', { person });
    if (reviewer.error) throw new Error(`Could not check the reviewer: ${reviewer.error.code}`);
    if (reviewer.data !== true) return refuse('not allowed');

    const wanted = readRequest(text);
    if (!wanted) return { status: 400, body: { error: 'bad request' } };
    const { data, error } = await reviews.call(wanted.name, { person, ...wanted.values });
    if (error) {
      if (Object.hasOwn(refusals, error.message)) return refuse(error.message);
      throw new Error(`${wanted.name} failed: ${error.code}`);
    }
    if (wanted.name !== 'get_review_queue') return { status: 200, body: { done: true } };

    const { count, clips } = data as SavedQueue;
    const queue: ReviewQueue = {
      count,
      clips: clips.map(({ playbackId, coverSecond, ...clip }) => ({
        ...clip,
        links: playbackId ? signLinks(key, playbackId, coverSecond, now) : null,
      })),
      secondsLeft: linkSeconds,
    };
    return { status: 200, body: queue };
  } catch (error) {
    console.error('Could not review', error instanceof Error ? error.message : 'unknown');
    return { status: 500, body: { error: 'failed' } };
  }
}

function refuse(error: string): Answer {
  return { status: refusals[error], body: { error } };
}

const isId = (value: unknown): value is string =>
  typeof value === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);

/** The database function to run and what to give it. Null when the request makes no sense. */
function readRequest(text: string): { name: string; values: Record<string, unknown> } | null {
  let body: Record<string, unknown> | null;
  try {
    body = JSON.parse(text);
  } catch {
    return null;
  }
  if (!body) return null;
  const { action, clipId, skip = 0, reason, showsNightlife, caption = null, removePlaces = [] } = body;
  if (action === 'list') {
    const isFine = Number.isInteger(skip) && (skip as number) >= 0 && (skip as number) <= 1_000_000;
    return isFine ? { name: 'get_review_queue', values: { skip } } : null;
  }
  if (!isId(clipId)) return null;
  if (action === 'approve') {
    if (typeof showsNightlife !== 'boolean' || (caption !== null && typeof caption !== 'string')) return null;
    if (!Array.isArray(removePlaces) || !removePlaces.every(isId)) return null;
    return {
      name: 'approve_clip',
      values: { clip_id: clipId, shows_nightlife: showsNightlife, caption, remove_places: removePlaces },
    };
  }
  if ((action !== 'reject' && action !== 'take-down') || typeof reason !== 'string') return null;
  return { name: action === 'reject' ? 'reject_clip' : 'take_down_clip', values: { clip_id: clipId, reason } };
}
