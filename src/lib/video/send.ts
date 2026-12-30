// Sends one clip's video to where clips are hosted. Our own native module trims it and takes out its
// location first. Anyone with the upload link can send a file to it, so the link is never saved, logged
// or put in an error.

import { File, UploadType } from 'expo-file-system';

import CleanVideo from '../../../modules/clean-video';
import { myId } from '../request';
import { DataError, type LocalVideo } from '../shapes';
import { supabase } from '../supabase';
import { askFunction } from './ask';

const MAX_WAIT_MS = 20_000;

/**
 * Returns the new clip's ID once the whole file has arrived. `onProgress` gets 0 to 1. Stops if the
 * person signs out, because the clip would belong to whoever is signed in when it is made.
 */
export async function sendVideo(video: LocalVideo, onProgress: (share: number) => void): Promise<string> {
  if (!CleanVideo) throw new DataError('failed', 'Posting needs a newer build of the app');
  const { uri, trimStartSeconds: start, trimEndSeconds: end } = video;
  const personId = await myId();
  const stop = new AbortController();
  const { data: watching } = supabase.auth.onAuthStateChange((_event, session) => {
    if (session?.user.id !== personId) stop.abort();
  });
  let file: File | null = null;
  try {
    file = new File(await CleanVideo.cleanVideo(uri, start, end));
    if (stop.signal.aborted) throw new DataError('signed-out');
    // Taking one end from the other can give 90.00000000000001.
    const seconds = Math.round((end - start) * 1000) / 1000;
    const { clipId, url } = await askFunction<{ clipId: string; url: string }>('create-upload', { seconds }, MAX_WAIT_MS);
    if (stop.signal.aborted) throw new DataError('signed-out');
    const answer = await file
      .upload(url, {
        httpMethod: 'PUT',
        uploadType: UploadType.BINARY_CONTENT,
        headers: { 'Content-Type': 'video/mp4' },
        // Carries on while the person uses another app.
        sessionType: 'background',
        signal: stop.signal,
        onProgress: ({ bytesSent, totalBytes }) => {
          if (totalBytes > 0) onProgress(Math.min(bytesSent / totalBytes, 1));
        },
      })
      .catch(() => null);
    if (stop.signal.aborted) throw new DataError('signed-out');
    if (!answer) throw new DataError('offline', 'The video did not arrive');
    if (answer.status < 200 || answer.status > 299) throw new DataError('failed', `The video was refused: ${answer.status}`);
    return clipId;
  } finally {
    watching.subscription.unsubscribe();
    // Also runs when sending fails, and a file that is already gone is not a problem.
    if (file?.exists) file.delete();
  }
}
