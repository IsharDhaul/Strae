// Test videos kept in the app until Reels shows real clips (C6), and then deleted. We drew them in code,
// so there is no footage to license. Real clips play through src/lib/video/ instead.

import type { ImageSource } from 'expo-image';
import type { VideoSource } from 'expo-video';

type ClipVideoFiles = { video: VideoSource; still: ImageSource | number };

const sampleVideos: Record<string, ClipVideoFiles | undefined> = {
  'sample-video-sunrise': {
    video: require('@/assets/sample-clips/sunrise.mp4'),
    still: require('@/assets/sample-clips/sunrise.jpg'),
  },
  'sample-video-belem': {
    video: require('@/assets/sample-clips/belem.mp4'),
    still: require('@/assets/sample-clips/belem.jpg'),
  },
  'sample-video-bridge': {
    video: require('@/assets/sample-clips/bridge.mp4'),
    still: require('@/assets/sample-clips/bridge.jpg'),
  },
  'sample-video-gates': {
    video: require('@/assets/sample-clips/gates.mp4'),
    still: require('@/assets/sample-clips/gates.jpg'),
  },
  'sample-video-castle': {
    video: require('@/assets/sample-clips/castle.mp4'),
    still: require('@/assets/sample-clips/castle.jpg'),
  },
  'sample-video-ruins': {
    video: require('@/assets/sample-clips/ruins.mp4'),
    still: require('@/assets/sample-clips/ruins.jpg'),
  },
};

/** Null for a real clip. */
export function videoFor(videoId: string): ClipVideoFiles | null {
  return sampleVideos[videoId] ?? null;
}
