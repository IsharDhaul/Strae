// Stage 7 in PRD section 11: trims each shot's clip to its length and crops it to a phone's shape.
// It cuts the same part, with the same crop, that the footage check looked at. A quick clip has no
// voice to follow, so the lengths come from config.ts.

import { mkdirSync, renameSync } from 'node:fs';
import { join } from 'node:path';

import { endCardSeconds, footage, video } from '../config.ts';
import { ShortsError } from '../lib/errors.ts';
import { CROP, runFfmpeg, runFfprobe, videoFacts, type VideoFacts } from '../lib/ffmpeg.ts';
import { readJson } from '../lib/files.ts';
import { clipKey } from '../lib/used-clips.ts';
import type { FootageCheckResult } from './footage-check.ts';
import type { Stage } from './stage.ts';

/** Lengths are in frames, because a video can only be cut between two of them. Files are inside the short's folder. */
export type CutResult = { shots: { clip: string; file: string; frames: number }[]; endCardFrames: number; totalSeconds: number };

export const cutStage: Stage = {
  name: 'cut',
  async run({ folder, log, runFfmpeg: cut = runFfmpeg, runFfprobe: probe = runFfprobe }): Promise<CutResult> {
    const { shots } = readJson<FootageCheckResult>(join(folder, 'footage-check.json'));
    const plan = planOf(shots.map(({ seconds }) => seconds));
    mkdirSync(join(folder, 'build'), { recursive: true });

    const files: string[] = [];
    for (const [index, { file: clip }] of shots.entries()) {
      const frames = plan.frames[index];
      const name = `seg-${String(index + 1).padStart(2, '0')}`;
      const file = join('build', `${name}.mp4`);
      // It gets its real name only once it is checked, so a broken shot is never used.
      const unfinished = join(folder, 'build', `${name}.part.mp4`);
      await cut(cutArgs(join(folder, clip), frames, unfinished));
      const problem = problemWith(await videoFacts(probe, unfinished), frames);
      if (problem) throw new ShortsError(`Shot ${index + 1} was not cut right: ${problem}. Start the topic again to get other clips.`);
      renameSync(unfinished, join(folder, file));
      log(`Shot ${index + 1}: ${frames / video.fps} s, ${file}`);
      files.push(file);
    }
    log(`With the end card, the video will last ${plan.totalSeconds} s.`);
    return { shots: files.map((file, i) => ({ clip: clipKey(shots[i].clip), file, frames: plan.frames[i] })), endCardFrames: plan.endCardFrames, totalSeconds: plan.totalSeconds };
  },
};

/** How many frames each shot and the end card get. Refuses a video that is too short or too long. */
export function planOf(shotLengths: number[]): { frames: number[]; endCardFrames: number; totalSeconds: number } {
  const frames = shotLengths.map((seconds) => Math.round(seconds * video.fps));
  const endCardFrames = Math.round(endCardSeconds * video.fps);
  const totalSeconds = frames.reduce((sum, count) => sum + count, endCardFrames) / video.fps;
  if (totalSeconds < video.minSeconds || totalSeconds > video.maxSeconds) {
    throw new ShortsError(`The video would last ${totalSeconds} s, and a quick clip lasts ${video.minSeconds} to ${video.maxSeconds} s.`);
  }
  return { frames, endCardFrames, totalSeconds };
}

export function cutArgs(clip: string, frames: number, file: string): string[] {
  return [
    ...['-ss', String(footage.startSeconds), '-i', clip],
    // Only the picture: no sound, and nothing about who made the clip.
    ...['-map', '0:v:0', '-an', '-map_metadata', '-1', '-map_chapters', '-1'],
    // Without start_time, a clip with no frame at exactly this moment would start with a gap.
    // Some clips use a wider range of brightness values, so all are brought to the usual one.
    ...['-vf', `${CROP},setsar=1,fps=${video.fps}:start_time=0,scale=out_range=tv,format=yuv420p`, '-frames:v', String(frames)],
    ...['-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', file],
  ];
}

export function problemWith(facts: VideoFacts, frames: number): string | null {
  if (facts.width !== video.width || facts.height !== video.height) return `it is ${facts.width} × ${facts.height}`;
  if (facts.fps !== video.fps) return `it has ${facts.fps} frames a second`;
  if (facts.frames !== frames) return `it has ${facts.frames} frames instead of ${frames}`;
  if (facts.startsAt !== 0) return `it starts ${facts.startsAt} s late`;
  if (facts.isHdr) return 'it is HDR video';
  return facts.hasSound ? 'it has sound' : null;
}
