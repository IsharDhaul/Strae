// The one playback module: the only code in the app that knows where clips are hosted. Its links let
// anyone who has them watch the clip, so they are never saved on the phone or logged.

import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js';
import { Image } from 'expo-image';
import type { VideoSource } from 'expo-video';

import { DataError, type FailureReason } from '../shapes';
import { supabase } from '../supabase';
import { keepLinks, type PicturesAnswer, type VideoAnswer } from './links';

const MAX_WAIT_MS = 10_000;
/** Shorter, because search results and chats wait for their pictures. */
const MAX_PICTURES_WAIT_MS = 3000;

const links = keepLinks({
  video: (clipId) => askForLinks<VideoAnswer>({ clipId }, MAX_WAIT_MS),
  pictures: (clipIds) => askForLinks<PicturesAnswer>({ clipIds }, MAX_PICTURES_WAIT_MS),
});

export type ClipVideoFiles = { video: VideoSource; pictureUrl: string };

/** Ask just before it is needed. `isFresh` is for "Try again". Throws a `DataError`. */
export async function getClipVideo(clipId: string, options?: { isFresh: boolean }): Promise<ClipVideoFiles> {
  const { video, picture } = await links.video(clipId, options);
  return { video: { uri: video, contentType: 'hls' }, pictureUrl: picture };
}

/** Links to the clips' still pictures by clip ID, up to 100 in one request. Show them with `cachePolicy="memory"`. */
export function getClipPictures(clipIds: string[]): Promise<Record<string, string>> {
  return links.pictures(clipIds);
}

let personId: string | null = null;
supabase.auth.onAuthStateChange((_event, session) => {
  const nextId = session?.user.id ?? null;
  if (personId !== null && nextId !== personId) {
    links.forget();
    void Image.clearMemoryCache();
  }
  personId = nextId;
});

async function askForLinks<T>(body: { clipId: string } | { clipIds: string[] }, timeout: number): Promise<T> {
  const { data, error } = await supabase.functions.invoke<T>('play-clip', { body, timeout });
  if (error || !data) throw new DataError(reasonFor(error));
  return data;
}

function reasonFor(error: unknown): FailureReason {
  if (error instanceof FunctionsFetchError) return 'offline';
  if (!(error instanceof FunctionsHttpError)) return 'failed';
  const { status } = error.context as Response;
  if (status === 401) return 'signed-out';
  return status === 404 ? 'not-found' : 'failed';
}
