import { createVideoPlayer, type VideoThumbnail } from 'expo-video';

/** A still from a video, ready for expo-image. */
export type Frame = VideoThumbnail | string;

const MAX_WIDTH = 400;

/** How often to look for the video, and for how long. One kept in iCloud was fetched before this. */
const CHECK_EVERY_MS = 50;
const GIVE_UP_MS = 10_000;

/** Stills at these seconds. Made on the phone; the video goes nowhere. */
export async function makeFrames(uri: string, seconds: number[]): Promise<Frame[]> {
  // The video goes in here and not through `replaceAsync`. A player made empty clears itself a
  // moment later, which can throw away a video that was put in meanwhile.
  const player = createVideoPlayer(uri);
  try {
    // Until the video is in the player it answers with an empty list, not an error, and no event
    // says reliably when it is in. A video that can't be opened does give an error.
    for (let waited = 0; waited < GIVE_UP_MS; waited += CHECK_EVERY_MS) {
      const frames = await player.generateThumbnailsAsync(seconds, { maxWidth: MAX_WIDTH });
      if (frames.length > 0) return frames;
      await new Promise((resolve) => setTimeout(resolve, CHECK_EVERY_MS));
    }
    throw new Error('The video did not load, so it has no stills');
  } finally {
    player.release();
  }
}
