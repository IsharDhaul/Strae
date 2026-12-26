import { createVideoPlayer, type VideoThumbnail } from 'expo-video';

/** A still from a video, ready for expo-image. */
export type Frame = VideoThumbnail | string;

const MAX_WIDTH = 400;

/** Stills at these seconds. Made on the phone; the video goes nowhere. */
export async function makeFrames(uri: string, seconds: number[]): Promise<Frame[]> {
  const player = createVideoPlayer(null);
  try {
    await player.replaceAsync(uri);
    return await player.generateThumbnailsAsync(seconds, { maxWidth: MAX_WIDTH });
  } finally {
    player.release();
  }
}
