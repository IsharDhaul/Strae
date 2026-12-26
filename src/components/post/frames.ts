import { createVideoPlayer, type VideoThumbnail } from 'expo-video';

/** A still from a video, ready for expo-image. */
export type Frame = VideoThumbnail | string;

const MAX_WIDTH = 400;

/** Stills at these seconds. Made on the phone; the video goes nowhere. */
export async function makeFrames(uri: string, seconds: number[]): Promise<Frame[]> {
  const player = createVideoPlayer(null);
  try {
    await player.replaceAsync(uri);
    const frames = await player.generateThumbnailsAsync(seconds, { maxWidth: MAX_WIDTH });
    // It answers with an empty list, not an error, when the video never loaded.
    if (frames.length === 0) throw new Error('The video did not load, so it has no stills');
    return frames;
  } finally {
    player.release();
  }
}
