// Runs FFmpeg, and holds the one crop that both the footage check and the cut use, so what was
// checked is what people see.

import { execFile } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import { z } from 'zod';

import { footage, footageCheck, video } from '../config.ts';
import { ClipUnavailable, ShortsError } from './errors.ts';
import { fileExists } from './files.ts';

/** Tests put a stand-in here, so they need no FFmpeg. */
export type RunFfmpeg = (args: string[]) => Promise<void>;
/** FFprobe comes with FFmpeg and describes a video. Returns what it prints. */
export type RunFfprobe = (args: string[]) => Promise<string>;

/** Fills a phone's tall frame and cuts off what sticks out (PRD section 11). Pixels that are not square are made square first. */
export const CROP = `scale=iw*sar:ih,setsar=1,scale=${video.width}:${video.height}:force_original_aspect_ratio=increase,crop=${video.width}:${video.height}`;

export const runFfmpeg: RunFfmpeg = async (args) => void (await runTool('ffmpeg', ['-v', 'error', '-nostdin', '-y', ...args]));
export const runFfprobe: RunFfprobe = (args) => runTool('ffprobe', ['-v', 'error', ...args]);

function runTool(tool: 'ffmpeg' | 'ffprobe', args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(tool, args, { timeout: 120_000 }, (error, output) => {
      if (!error) return resolve(output);
      const missing = 'code' in error && error.code === 'ENOENT';
      reject(missing ? new ShortsError('FFmpeg is missing. Install it with: brew install ffmpeg') : new ClipUnavailable('FFmpeg could not read this video'));
    });
  });
}

const Probe = z.object({
  streams: z.array(
    z.object({
      codec_type: z.string(),
      width: z.number().optional(),
      height: z.number().optional(),
      avg_frame_rate: z.string().optional(),
      nb_read_frames: z.string().optional(),
      start_time: z.string().optional(),
      color_transfer: z.string().optional(),
    }),
  ),
});
export type VideoFacts = { width: number; height: number; fps: number; frames: number; startsAt: number; isHdr: boolean; hasSound: boolean };

/** Counts the frames by reading them all, because a file can claim a length it doesn't have. */
export async function videoFacts(run: RunFfprobe, file: string): Promise<VideoFacts> {
  const { streams } = Probe.parse(JSON.parse(await run(['-count_frames', '-show_streams', '-of', 'json', file])));
  const picture = streams.find(({ codec_type: type }) => type === 'video');
  const [frames, seconds] = (picture?.avg_frame_rate ?? '0/1').split('/').map(Number);
  return {
    width: picture?.width ?? 0,
    height: picture?.height ?? 0,
    fps: frames / seconds,
    frames: Number(picture?.nb_read_frames ?? 0),
    startsAt: Number(picture?.start_time ?? 0),
    // The two kinds of HDR. Phones film in them, and they look washed out next to normal video.
    isHdr: ['smpte2084', 'arib-std-b67'].includes(picture?.color_transfer ?? ''),
    hasSound: streams.some(({ codec_type: type }) => type === 'audio'),
  };
}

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
