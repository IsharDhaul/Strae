// Stage 7 in PRD section 11: trims each shot's clip to its length and crops it to a phone's shape.
// It cuts from the same part, with the same crop, that the footage check looked at. The style says how
// long each picture lasts, and then the cuts move onto the hits in the music. Shorts from before
// styles have the lengths in config.ts.

import { mkdirSync, renameSync } from 'node:fs';
import { join } from 'node:path';

import { endCardSeconds, footage, styles, video } from '../config.ts';
import { cutTimes, listenTo, type CutTimes } from '../lib/beats.ts';
import { ClipUnavailable, ShortsError } from '../lib/errors.ts';
import { CROP, runFfmpeg, runFfprobe, videoFacts, type VideoFacts } from '../lib/ffmpeg.ts';
import { readJson } from '../lib/files.ts';
import { MUSIC_FOLDER, trackFor } from '../lib/music.ts';
import { timelineOf, wordsOver, type Style } from '../lib/styles.ts';
import { clipKey } from '../lib/used-clips.ts';
import type { FootageCheckResult } from './footage-check.ts';
import type { ScriptResult } from './script.ts';
import type { Stage, StageContext } from './stage.ts';

/** One picture. `of` is which checked clip it shows, counted from 0, and `text` its words. Shorts from before styles show each clip once, in order, and have neither. */
export type CutShot = { clip: string; file: string; frames: number; of?: number; text?: string | null };
/** Lengths are in frames, because a video can only be cut between two of them. Files are inside the short's folder. */
export type CutResult = {
  shots: CutShot[];
  /** None for a short with a style, which has a small wordmark over its last picture. */
  endCardFrames: number;
  totalSeconds: number;
  /** The track the cuts follow, and where in it the video starts. Only for shorts with a style. */
  music?: { file: string; start: number; hasDrop: boolean };
};

/** What to cut: which checked clip, from which moment of the file, and for how long. */
type Piece = { of: number; from: number; frames: number; text?: string | null };

export const cutStage: Stage = {
  name: 'cut',
  async run(context): Promise<CutResult> {
    const { folder, log, runFfmpeg: cut = runFfmpeg, runFfprobe: probe = runFfprobe } = context;
    const { shots } = readJson<FootageCheckResult>(join(folder, 'footage-check.json'));
    const { pieces, endCardFrames, totalSeconds, music } = await planFor(context);
    mkdirSync(join(folder, 'build'), { recursive: true });

    const done: CutShot[] = [];
    for (const [index, { of, from, frames, text }] of pieces.entries()) {
      const name = `seg-${String(index + 1).padStart(2, '0')}`;
      const file = join('build', `${name}.mp4`);
      // It gets its real name only once it is checked, so a broken shot is never used.
      const unfinished = join(folder, 'build', `${name}.part.mp4`);
      await cut(cutArgs(join(folder, shots[of].file), frames, unfinished, from));
      const problem = problemWith(await videoFacts(probe, unfinished), frames);
      if (problem) throw new ShortsError(`Shot ${index + 1} was not cut right: ${problem}. Start the topic again to get other clips.`);
      renameSync(unfinished, join(folder, file));
      log(`Shot ${index + 1}: ${(frames / video.fps).toFixed(2)} s, ${file}`);
      done.push({ clip: clipKey(shots[of].clip), file, frames, ...(text === undefined ? {} : { of, text }) });
    }
    log(`The video will last ${totalSeconds.toFixed(2)} s.`);
    return { shots: done, endCardFrames, totalSeconds, ...(music ? { music } : {}) };
  },
};

/** How a short is cut. One from before styles keeps its fixed lengths and its end card. */
async function planFor(context: StageContext): Promise<{ pieces: Piece[]; endCardFrames: number; totalSeconds: number; music?: CutResult['music'] }> {
  const { folder, request, log, runFfmpeg: run = runFfmpeg } = context;
  const { shots, cityLabel } = readJson<FootageCheckResult>(join(folder, 'footage-check.json'));
  const scriptFile = join(folder, 'script.json');
  const { style, notCity = null, hook, mood } = readJson<ScriptResult>(scriptFile);
  if (!style) {
    const { frames, ...plan } = planOf(shots.map(({ seconds }) => seconds));
    return { ...plan, pieces: frames.map((count, of) => ({ of, from: footage.startSeconds, frames: count })) };
  }

  const musicFolder = context.musicFolder ?? MUSIC_FOLDER;
  const track = trackFor(request.id, mood ?? null, { workFolder: context.workFolder, musicFolder });
  const timeline = timelineOf(style, shots.length);
  mkdirSync(join(folder, 'build'), { recursive: true });
  const sound = await listenTo(run, join(musicFolder, track.file), join(folder, 'build', 'listen.pcm')).catch((error: unknown) => {
    throw error instanceof ClipUnavailable ? new ShortsError(`The music file ${track.file} can't be played. Download it again from ${track.url}.`) : error;
  });
  const lengths = timeline.pictures.map(({ seconds }) => seconds);
  const total = lengths.reduce((sum, seconds) => sum + seconds, 0);
  const wanted = lengths.slice(0, -1).map((_, i) => lengths.slice(0, i + 1).reduce((sum, seconds) => sum + seconds, 0));
  // `drop` is a picture, and the cut before it is one lower.
  const times = cutTimes(wanted, total, timeline.drop === null ? null : timeline.drop - 1, sound);
  if (timeline.drop !== null) {
    log(times.hasDrop ? `Music: starts ${times.start.toFixed(1)} s into ${track.title}, so that its drop comes with picture ${timeline.drop + 1}.` : `Music: ${track.title} has no clear drop, so the cuts only follow its hits. A track that gets louder at once would suit this style better.`);
  }
  const words = wordsOver(timeline, { style, notCity, hook, city: cityLabel?.text ?? request.city }, shots.map(({ screenText }) => screenText));
  const { frames, totalSeconds } = framesOf(times, total);
  const pieces: Piece[] = [];
  for (const [i, { shot, from, isContinued }] of timeline.pictures.entries()) {
    const before = pieces.at(-1);
    // Goes on at the very next frame, wherever the music moved the change of words.
    const start = isContinued && before ? before.from + before.frames / video.fps : startIn(style, from, frames[i]);
    pieces.push({ of: shot, from: start, frames: frames[i], text: words[i] });
  }
  return {
    pieces,
    endCardFrames: 0,
    totalSeconds,
    music: { file: track.file, start: times.start, hasDrop: times.hasDrop },
  };
}

/** A picture that got longer to meet the music starts earlier, so it never shows a part that was not checked. */
function startIn(style: Style, from: number, frames: number): number {
  return footage.startSeconds + Math.max(0, Math.min(from, styles[style].seconds - frames / video.fps));
}

/** Turns moments into whole frames, counted from the start so that small errors don't add up. */
export function framesOf({ cuts }: Pick<CutTimes, 'cuts'>, total: number): { frames: number[]; totalSeconds: number } {
  const edges = [0, ...cuts, total].map((time) => Math.round(time * video.fps));
  const totalSeconds = edges.at(-1)! / video.fps;
  refuseLength(totalSeconds);
  return { frames: edges.slice(1).map((edge, i) => edge - edges[i]), totalSeconds };
}

/** For shorts from before styles: how many frames each shot and the end card get. Refuses a video that is too short or too long. */
export function planOf(shotLengths: number[]): { frames: number[]; endCardFrames: number; totalSeconds: number } {
  const frames = shotLengths.map((seconds) => Math.round(seconds * video.fps));
  const endCardFrames = Math.round(endCardSeconds * video.fps);
  const totalSeconds = frames.reduce((sum, count) => sum + count, endCardFrames) / video.fps;
  refuseLength(totalSeconds);
  return { frames, endCardFrames, totalSeconds };
}

function refuseLength(seconds: number): void {
  if (seconds >= video.minSeconds && seconds <= video.maxSeconds) return;
  throw new ShortsError(`The video would last ${seconds} s, and a quick clip lasts ${video.minSeconds} to ${video.maxSeconds} s.`);
}

export function cutArgs(clip: string, frames: number, file: string, from: number = footage.startSeconds): string[] {
  return [
    ...['-ss', String(Number(from.toFixed(3))), '-i', clip],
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
