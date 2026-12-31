// Deletes someone's own clip. The database goes first, so the clip is gone from the app whatever Mux does.
// The database also lists the clip's files, and `npm run clean` in pipeline/ finishes what is left here.

import { deleteFile, type ListedFile } from './delete-file.ts';
import type { MuxToken } from './mux.ts';
import type { Answer } from './play-clip.ts';

/** Nobody should have to wait for Mux to see their clip go. */
export const maxWaitMs = 5000;

export type Deletions = {
  /** Null when nobody is signed in. */
  whoIsAsking(): Promise<string | null>;
  /** The clip's files, or null when this person has no such clip. None for a clip that is kept as evidence. */
  remove(personId: string, clipId: string): Promise<ListedFile[] | null>;
  /** Takes a file off the list. */
  finish(fileId: string): Promise<void>;
};

/** `text` is the request's body: `{ clipId }`. */
export async function deleteUpload(text: string, deletions: Deletions, token: MuxToken, waitMs = maxWaitMs): Promise<Answer> {
  let files: ListedFile[] | null;
  try {
    const personId = await deletions.whoIsAsking();
    if (!personId) return { status: 401, body: { error: 'signed out' } };
    const clipId = readClipId(text);
    if (!clipId) return { status: 400, body: { error: 'bad request' } };
    files = await deletions.remove(personId, clipId);
  } catch (error) {
    log('Could not delete a clip', error);
    return { status: 500, body: { error: 'failed' } };
  }
  // The same for someone else's clip, so nobody learns that it exists.
  if (!files) return { status: 404, body: { error: 'not found' } };

  let timer: ReturnType<typeof setTimeout> | undefined;
  const tooLate = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, waitMs);
  });
  await Promise.race([Promise.all(files.map((file) => deleteAtMux(file, deletions, token))), tooLate]);
  clearTimeout(timer);
  return { status: 200, body: { deleted: true } };
}

async function deleteAtMux(file: ListedFile, deletions: Deletions, token: MuxToken): Promise<void> {
  try {
    if (await deleteFile(token, file)) await deletions.finish(file.id);
  } catch (error) {
    log('A deleted clip still has a file at Mux, which stays on the list', error);
  }
}

function log(what: string, error: unknown): void {
  console.error(what, error instanceof Error ? error.message : 'unknown');
}

function readClipId(text: string): string | null {
  try {
    const clipId = (JSON.parse(text) as { clipId?: unknown } | null)?.clipId;
    return typeof clipId === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(clipId) ? clipId : null;
  } catch {
    return null;
  }
}
