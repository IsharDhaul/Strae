// expo-video cannot make stills in a browser, where we check screens. This draws them on a canvas.

import type { Frame } from './frames';

const MAX_WIDTH = 400;

export async function makeFrames(uri: string, seconds: number[]): Promise<Frame[]> {
  const video = document.createElement('video');
  video.muted = true;
  video.preload = 'auto';
  await when(video, 'loadeddata', () => (video.src = uri));

  const canvas = document.createElement('canvas');
  canvas.width = Math.min(MAX_WIDTH, video.videoWidth);
  canvas.height = Math.round((canvas.width * video.videoHeight) / video.videoWidth);

  const frames: Frame[] = [];
  for (const second of seconds) {
    await when(video, 'seeked', () => (video.currentTime = second));
    canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height);
    frames.push(canvas.toDataURL('image/jpeg'));
  }
  return frames;
}

function when(video: HTMLVideoElement, event: string, start: () => void): Promise<void> {
  return new Promise((resolve, reject) => {
    video.addEventListener(event, () => resolve(), { once: true });
    video.addEventListener('error', () => reject(new Error('The video could not be read')), { once: true });
    start();
  });
}
