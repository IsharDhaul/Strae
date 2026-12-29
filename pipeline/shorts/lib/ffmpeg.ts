// Runs FFmpeg, and holds the one crop that both the footage check and the cut use, so what was
// checked is what people see.

import { execFile } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import { footage, footageCheck, video } from '../config.ts';
import { ClipUnavailable, ShortsError } from './errors.ts';
import { fileExists } from './files.ts';

/** Tests put a stand-in here, so they need no FFmpeg. */
export type RunFfmpeg = (args: string[]) => Promise<void>;

/** Fills a phone's tall frame and cuts off what sticks out (PRD section 11). */
export const CROP = `scale=${video.width}:${video.height}:force_original_aspect_ratio=increase,crop=${video.width}:${video.height}`;

export const runFfmpeg: RunFfmpeg = (args) =>
  new Promise((resolve, reject) => {
    execFile('ffmpeg', ['-v', 'error', '-nostdin', '-y', ...args], { timeout: 120_000 }, (error) => {
      if (!error) return resolve();
      const missing = 'code' in error && error.code === 'ENOENT';
      reject(missing ? new ShortsError('FFmpeg is missing. Install it with: brew install ffmpeg') : new ClipUnavailable('FFmpeg could not read this video'));
    });
  });

/** Moments near the start, in the middle and near the end of the part of the clip we would use. */
export function frameTimes(seconds: number): number[] {
  return [0.1, 0.5, 0.9].map((part) => footage.startSeconds + seconds * part);
}

/** Saves the three frames as pictures, cropped like the finished video, and returns where they are. */
export async function saveFrames(run: RunFfmpeg, clip: string, seconds: number, folder: string, name: string): Promise<string[]> {
  mkdirSync(folder, { recursive: true });
  const files: string[] = [];
  for (const [index, time] of frameTimes(seconds).entries()) {
    const file = join(folder, `${name}-${index + 1}.jpg`);
    const scale = `scale=${footageCheck.frameWidth}:-2`;
    // No metadata, so a picture holds nothing about who made the clip.
    await run(['-ss', time.toFixed(2), '-i', clip, '-frames:v', '1', '-vf', `${CROP},${scale}`, '-map_metadata', '-1', '-q:v', '3', file]);
    if (!fileExists(file)) throw new ClipUnavailable('FFmpeg found no picture in part of this video');
    files.push(file);
  }
  return files;
}
