// Deletes one video file at Mux, from the list the database keeps of clips that are gone. A file can
// arrive after its clip was deleted, so "there is no file" only counts once its upload link has ended.

import type { MuxToken } from './mux.ts';
import { cancelUpload, deleteVideo, findUpload } from './mux.ts';

/** How long Mux takes files for an upload link, unless told otherwise. */
const uploadLinkSeconds = 60 * 60;

/** A row of `files_to_delete`. */
export type ListedFile = { id: string; video_upload_id: string | null; video_asset_id: string | null; listed_at: string };

/** True once the file is gone for good. False means look again later. Throws when Mux gives no clear answer. */
export async function deleteFile(token: MuxToken, file: Omit<ListedFile, 'id'>, now = new Date()): Promise<boolean> {
  const { video_upload_id: uploadId, video_asset_id: savedId } = file;
  // Asked even when the video's ID is known. A key for another Mux account doesn't know the upload and
  // fails here. Without this, "no such video" would look the same as "already deleted".
  let upload = uploadId ? await findUpload(token, uploadId) : null;
  if (upload?.isWaiting && !(await cancelUpload(token, uploadId!))) {
    // The file arrived between the two questions.
    upload = await findUpload(token, uploadId!);
  }
  const videoId = upload?.videoId ?? savedId;
  if (videoId) {
    await deleteVideo(token, videoId);
    return true;
  }
  // The link is older than this row, so by then it has ended whatever Mux did with the cancelling.
  return now.getTime() - new Date(file.listed_at).getTime() > uploadLinkSeconds * 1000;
}
