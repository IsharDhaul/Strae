// Posting a clip, and the user's own uploads. The video goes first and its details follow. The server
// sends the clip to review once it has both, and a person has to approve it.

import { ask, myId } from '../request';
import { DataError, type LocalVideo, type Upload, type UploadDetails, type UploadSuggestions } from '../shapes';
import { supabase } from '../supabase';
import { getClipPictures } from '../video';
import { askFunction } from '../video/ask';
import { sendVideo } from '../video/send';

const UPLOAD = 'id, status, status_reason, caption, created_at';
/** As many as one request for pictures takes. */
const MAX_PICTURES = 100;
/** The server itself waits at most five seconds for Mux. */
const DELETE_WAIT_MS = 15_000;

type UploadRow = {
  id: string;
  status: Upload['status'] | 'team-only';
  status_reason: string | null;
  caption: string;
  created_at: string;
};

/** The user's own, newest first, with where each one stands. */
export async function getUploads(): Promise<Upload[]> {
  // Everyone can read live clips, so this has to say whose.
  const rows = await ask(
    supabase.from('clips').select(UPLOAD).eq('uploader_id', await myId()).order('created_at', { ascending: false }),
  );
  // A clip has no picture until its video has arrived.
  const withPictures = rows.filter((row) => row.status !== 'uploading').slice(0, MAX_PICTURES);
  const pictures =
    withPictures.length === 0
      ? {}
      : await getClipPictures(withPictures.map((row) => row.id)).catch((error: unknown): Record<string, string> => {
          console.warn('Upload pictures did not load:', error instanceof DataError ? error.reason : 'unknown');
          return {};
        });
  return rows.map((row) => toUpload(row, pictures[row.id]));
}

/**
 * Sends one video and resolves once it has arrived. `onProgress` gets 0 to 1. Location data is
 * taken out of the file before it leaves the phone (R18).
 */
export async function uploadVideo(video: LocalVideo, onProgress: (share: number) => void): Promise<Upload> {
  const id = await sendVideo(video, onProgress);
  // Not read back from the server: if that failed, a video that has arrived would be sent again.
  return {
    id,
    status: 'uploading',
    statusReason: null,
    caption: '',
    poster: null,
    createdAt: new Date().toISOString(),
    clipId: null,
  };
}

/** Strae's guesses at where it was filmed. There are none in Phase 1: the uploader picks. */
export async function getUploadSuggestions(uploadId: string): Promise<UploadSuggestions> {
  return { city: null, places: [] };
}

/** Sends the clip to the review queue, once its video is ready. Safe to call again after a lost answer. */
export async function postUpload(uploadId: string, details: UploadDetails): Promise<Upload> {
  await ask(
    supabase.rpc('post_upload', {
      clip_id: uploadId,
      caption: details.caption,
      city_id: details.cityId,
      places: details.places.map(({ placeId, atSecond }) => ({ place_id: placeId, at_second: atSecond })),
      // The generated type leaves out that this one may be null.
      cover_second: details.coverSecond as number,
      confirms_ownership: details.confirmsOwnership,
    }),
  );
  return toUpload(await ask(supabase.from('clips').select(UPLOAD).eq('id', uploadId).single()));
}

/**
 * Takes it down everywhere, at any stage. Safe to call again after a lost answer. Its video is not always
 * erased at once, so never promise that: a clip that was reported is kept for a while (PRD section 6.7).
 */
export async function deleteUpload(uploadId: string): Promise<void> {
  try {
    await askFunction('delete-upload', { clipId: uploadId }, DELETE_WAIT_MS);
  } catch (error) {
    if (!(error instanceof DataError && error.reason === 'not-found')) throw error;
    // Usually it is already deleted, and there is nothing left to do. But a function that isn't deployed
    // answers "not found" too, so a clip the person can still see has not been deleted.
    const left = await ask(supabase.from('clips').select('id').eq('id', uploadId).eq('uploader_id', await myId()));
    if (left.length > 0) throw error;
  }
}

/** A signed creator accepting the license, which turns on the Creator badge (C7). */
export async function signCreatorLicense(version: string): Promise<void> {
  throw new DataError('failed', 'Signing the creator license is not built yet');
}

function toUpload(row: UploadRow, picture?: string): Upload {
  return {
    id: row.id,
    // Only the team can see it, so for its uploader it is still being checked.
    status: row.status === 'team-only' ? 'in-review' : row.status,
    statusReason: row.status_reason,
    caption: row.caption,
    poster: picture ? { url: picture, credit: null } : null,
    createdAt: row.created_at,
    clipId: row.status === 'live' ? row.id : null,
  };
}
