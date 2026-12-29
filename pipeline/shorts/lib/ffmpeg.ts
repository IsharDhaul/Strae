// Runs FFmpeg, and holds the one crop that both the footage check and the cut use, so what was
// checked is what people see.

import { execFile } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import { z } from 'zod';

import { footage, footageCheck, music, video } from '../config.ts';
import { ClipUnavailable, ShortsError } from './errors.ts';
import { fileExists } from './files.ts';

/** Returns what FFmpeg says, which is nothing unless it is asked to. Tests put a stand-in here. */
export type RunFfmpeg = (args: string[]) => Promise<string>;
/** FFprobe comes with FFmpeg and describes a video. Returns what it prints. */
export type RunFfprobe = (args: string[]) => Promise<string>;

/** Fills a phone's tall frame and cuts off what sticks out (PRD section 11). Pixels that are not square are made square first. */
export const CROP = `scale=iw*sar:ih,setsar=1,scale=${video.width}:${video.height}:force_original_aspect_ratio=increase,crop=${video.width}:${video.height}`;

export const runFfmpeg: RunFfmpeg = (args) => runTool('ffmpeg', ['-hide_banner', '-nostdin', '-y', ...(args.includes('-v') ? [] : ['-v', 'error']), ...args]);
export const runFfprobe: RunFfprobe = (args) => runTool('ffprobe', ['-v', 'error', ...args]);

function runTool(tool: 'ffmpeg' | 'ffprobe', args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(tool, args, { timeout: 120_000 }, (error, output, messages) => {
      if (!error) return resolve(tool === 'ffmpeg' ? messages : output);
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
/** Reads FFmpeg's answer. One we can't read is our own kind of error, so the final check can report it. */
function answerIn<T>(shape: z.ZodType<T>, json: string): T {
  try {
    return shape.parse(JSON.parse(json));
  } catch {
    throw new ShortsError("FFmpeg gave an answer we can't read.");
  }
}

export async function videoFacts(run: RunFfprobe, file: string): Promise<VideoFacts> {
  const { streams } = answerIn(Probe, await run(['-count_frames', '-show_streams', '-of', 'json', file]));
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

/** Cuts a frame into quarters. */
export const CLOSE_UPS = 'untile=2x2';

/** Saves each of the three frames as four quarters at full size, in the order they are read. */
export async function saveCloseUps(run: RunFfmpeg, clip: string, seconds: number, folder: string, name: string): Promise<string[]> {
  mkdirSync(folder, { recursive: true });
  const files: string[] = [];
  for (const [index, time] of frameTimes(seconds).entries()) {
    const quarters = join(folder, `${name}-${index + 1}-close-%d.jpg`);
    // The four quarters share one moment, so without passthrough FFmpeg drops three as repeats.
    const all = ['-frames:v', '4', '-fps_mode', 'passthrough'];
    await run(['-ss', time.toFixed(2), '-i', clip, '-vf', `${CROP},${CLOSE_UPS}`, ...all, '-map_metadata', '-1', '-q:v', '3', quarters]);
    files.push(...[1, 2, 3, 4].map((quarter) => quarters.replace('%d', String(quarter))));
  }
  if (!files.every(fileExists)) throw new ClipUnavailable('FFmpeg found no picture in part of this video');
  return files;
}

const Loudness = z.object({
  input_i: z.coerce.number(),
  input_tp: z.coerce.number(),
  input_lra: z.coerce.number(),
  input_thresh: z.coerce.number(),
  target_offset: z.coerce.number(),
});
/** `loudness` is in LUFS, how loud people hear it over the whole file. `peak` is the loudest moment. */
export type LoudnessFacts = { loudness: number; peak: number; range: number; threshold: number; offset: number };

export async function loudnessOf(run: RunFfmpeg, file: string): Promise<LoudnessFacts> {
  const { loudness, peak, range } = music;
  const filter = `loudnorm=I=${loudness}:TP=${peak}:LRA=${range}:print_format=json`;
  const said = await run(['-v', 'info', '-nostats', '-i', file, '-map', '0:a:0', '-af', filter, '-f', 'null', '-']);
  const json = said.slice(said.lastIndexOf('{'), said.lastIndexOf('}') + 1);
  // FFmpeg's word for the loudness of silence, which can't be made louder.
  if (json.includes('"-inf"')) throw new ShortsError('The music is silent.');
  const facts = answerIn(Loudness, json);
  return { loudness: facts.input_i, peak: facts.input_tp, range: facts.input_lra, threshold: facts.input_thresh, offset: facts.target_offset };
}
