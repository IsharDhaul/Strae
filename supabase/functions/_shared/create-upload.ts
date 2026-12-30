// Gives someone a one-time link to send a clip's video to. The clip is saved before the link is handed
// out, because Mux sends its message only once, and it has to find the clip.

import type { MuxToken } from './mux.ts';
import { cancelUpload, createUploadLink } from './mux.ts';
import type { Answer } from './play-clip.ts';

/** PRD section 6.7 */
const minSeconds = 5;
const maxSeconds = 90;

/** Why someone may not upload, in the words the database uses. */
export type Refusal = 'not allowed' | 'terms not accepted' | 'too many tries';

export type Uploads = {
  /** Null when nobody is signed in. */
  whoIsAsking(): Promise<string | null>;
  /** Null when they may upload. */
  check(personId: string): Promise<Refusal | null>;
  /** Checks again and saves the clip. */
  start(personId: string, uploadId: string, seconds: number): Promise<{ clipId: string } | { refusal: Refusal }>;
};

/** `text` is the request's body: `{ seconds }`, the length of the trimmed clip. */
export async function createUpload(text: string, uploads: Uploads, token: MuxToken): Promise<Answer> {
  try {
    const personId = await uploads.whoIsAsking();
    if (!personId) return { status: 401, body: { error: 'signed out' } };

    const seconds = readSeconds(text);
    if (seconds === null) return { status: 400, body: { error: 'bad request' } };
    if (seconds < minSeconds || seconds > maxSeconds) return { status: 400, body: { error: 'wrong length' } };

    // Asked first, so that someone who may not upload costs no request to Mux.
    const refusal = await uploads.check(personId);
    if (refusal) return refuse(refusal);

    const { uploadId, url } = await createUploadLink(token);
    let started: Awaited<ReturnType<Uploads['start']>> | null = null;
    try {
      started = await uploads.start(personId, uploadId, seconds);
    } finally {
      // Nobody has the link yet. If it can't be ended either, it stops working after an hour.
      if (!started || 'refusal' in started) await cancelUpload(token, uploadId).catch(() => false);
    }
    if ('refusal' in started) return refuse(started.refusal);
    return { status: 200, body: { clipId: started.clipId, url } };
  } catch (error) {
    console.error('Could not start an upload', error instanceof Error ? error.message : 'unknown');
    return { status: 500, body: { error: 'failed' } };
  }
}

function readSeconds(text: string): number | null {
  try {
    const seconds = (JSON.parse(text) as { seconds?: unknown } | null)?.seconds;
    return typeof seconds === 'number' ? seconds : null;
  } catch {
    return null;
  }
}

function refuse(refusal: Refusal): Answer {
  return { status: refusal === 'too many tries' ? 429 : 403, body: { error: refusal } };
}
