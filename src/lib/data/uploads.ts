// Posting a clip, and the user's own uploads. Sample data until C3 makes it real. The sample
// never sends a file anywhere, and an upload stays in review because a person has to approve it.

import type { LocalVideo, Upload, UploadDetails, UploadSuggestions } from '../shapes';
import { lisbon, senhoraDoMonte } from '../sample/places';
import { state } from '../sample/state';
import { found, newId, respond } from '../sample/tools';

/** The user's own, newest first, with where each one stands. */
export async function getUploads(): Promise<Upload[]> {
  return respond(state.uploads);
}

/**
 * Sends one video and resolves once it has arrived. `onProgress` gets 0 to 1. Location data is
 * taken out of the file before it leaves the phone (R18).
 */
export async function uploadVideo(video: LocalVideo, onProgress: (share: number) => void): Promise<Upload> {
  const upload: Upload = {
    id: newId('upload'),
    status: 'uploading',
    statusReason: null,
    caption: '',
    poster: null,
    createdAt: new Date().toISOString(),
    clipId: null,
  };
  state.uploads = [upload, ...state.uploads];
  for (const share of [0.25, 0.5, 0.75, 1]) {
    await respond(undefined);
    onProgress(share);
  }
  return respond(saveUpload({ ...found(state.uploads.find((old) => old.id === upload.id)), status: 'processing' }));
}

/** Strae's guesses at where it was filmed. The uploader confirms or changes them. */
export async function getUploadSuggestions(uploadId: string): Promise<UploadSuggestions> {
  return respond({ city: lisbon, places: [{ place: senhoraDoMonte, atSecond: 0 }] });
}

/** Sends the clip to the review queue. */
export async function postUpload(uploadId: string, details: UploadDetails): Promise<Upload> {
  const upload = found(state.uploads.find((old) => old.id === uploadId));
  return respond(saveUpload({ ...upload, caption: details.caption, status: 'in-review' }));
}

/** Takes it down everywhere, at any stage. */
export async function deleteUpload(uploadId: string): Promise<void> {
  state.uploads = state.uploads.filter((upload) => upload.id !== uploadId);
  return respond(undefined);
}

/** A signed creator accepting the license, which turns on the Creator badge (C7). */
export async function signCreatorLicense(version: string): Promise<void> {
  return respond(undefined);
}

function saveUpload(upload: Upload): Upload {
  state.uploads = state.uploads.map((old) => (old.id === upload.id ? upload : old));
  return upload;
}
