// Stage 8 in PRD section 11: draws the shots, their words and the end card with Remotion, then adds
// the music with FFmpeg at the loudness people expect from a video app.

import { copyFileSync, mkdirSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';

import { z } from 'zod';

import type { ShortCredits } from '../../../src/lib/shapes.ts';
import { music, video } from '../config.ts';
import { ClipUnavailable, ShortsError } from '../lib/errors.ts';
import { loudnessOf, runFfmpeg, runFfprobe, videoFacts, type RunFfmpeg } from '../lib/ffmpeg.ts';
import { fileExists, readJson } from '../lib/files.ts';
import { drawVideo } from '../lib/remotion.ts';
import { clipKey } from '../lib/used-clips.ts';
import type { ClipCredit } from '../sources/source.ts';
import { FONTS, type VideoProps } from '../template/layout.ts';
import type { CutResult } from './cut.ts';
import type { FootageCheckResult } from './footage-check.ts';
import type { Stage } from './stage.ts';

const Track = z.object({
  file: z.string(),
  title: z.string().min(1),
  artist: z.string().min(1),
  url: z.url(),
  license: z.url(),
  /** YouTube, Instagram and others may claim a video with this music. Our own app has no such check. */
  inContentId: z.boolean(),
});
export type Track = z.infer<typeof Track>;

export type RenderResult = {
  /** Inside the short's folder. */
  file: string;
  frames: number;
  loudness: number;
  /** What is really in this video, so the final check notices when the other records change later. */
  shown: { clip: string; text: string | null }[];
  /** What the app shows, with each clip's ID and license for our own records. */
  credits: Omit<ShortCredits, 'footage'> & { footage: (ClipCredit & { license: string })[] };
  track: Track;
};

const FONT_FOLDER = join(import.meta.dirname, '../../../assets/fonts');
const SHORTS = join(import.meta.dirname, '..');

export const renderStage: Stage = {
  name: 'render',
  async run(context): Promise<RenderResult> {
    const { folder, request, log, runFfmpeg: run = runFfmpeg, runFfprobe: probe = runFfprobe, drawVideo: draw = drawVideo } = context;
    const { shots } = readJson<FootageCheckResult>(join(folder, 'footage-check.json'));
    const cut = readJson<CutResult>(join(folder, 'cut.json'));
    if (shots.length !== cut.shots.length) throw new ShortsError('The cut has another number of shots than the footage check.');
    if (cut.shots.some(({ clip }, i) => clip !== clipKey(shots[i].clip))) {
      throw new ShortsError('The cut was made from other clips. Delete cut.json from the folder of this short, and resume it.');
    }
    const musicFolder = context.musicFolder ?? join(SHORTS, 'music');
    const track = chooseTrack(readTracks(), request.id);
    if (!fileExists(join(musicFolder, track.file))) {
      throw new ShortsError(`The music file ${track.file} is missing from shorts/music/. Download it from ${track.url}.`);
    }

    // Remotion only sees files in one folder, so everything it needs is copied there.
    const build = join(folder, 'build');
    const served = join(build, 'served');
    rmSync(served, { recursive: true, force: true });
    mkdirSync(served, { recursive: true });
    for (const font of Object.values(FONTS)) copyFileSync(join(FONT_FOLDER, font), join(served, font));
    const props: VideoProps = {
      shots: cut.shots.map(({ frames }, i) => ({ file: `shot-${i + 1}.mp4`, frames, text: shots[i].screenText })),
      endCardFrames: cut.endCardFrames,
    };
    cut.shots.forEach(({ file }, i) => copyFileSync(join(folder, file), join(served, props.shots[i].file)));

    const silent = join(build, 'silent.mp4');
    log('Drawing the video. The first time, this also downloads a browser.');
    await draw({ props, folder: served, bundleFolder: join(build, 'bundle'), file: silent });

    log(`Music: ${track.title} by ${track.artist}, ${track.url}`);
    const sound = join(build, 'music.wav');
    try {
      await prepareMusic(run, join(musicFolder, track.file), cut.totalSeconds, sound);
    } catch (error) {
      if (!(error instanceof ClipUnavailable)) throw error;
      throw new ShortsError(`The music file ${track.file} can't be played. Download it again from ${track.url}.`);
    }
    const unfinished = join(build, 'short.part.mp4');
    await run([
      ...['-i', silent, '-i', sound, '-map', '0:v:0', '-map', '1:a:0', '-map_metadata', '-1'],
      ...['-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', unfinished],
    ]);

    const frames = cut.shots.reduce((sum, shot) => sum + shot.frames, cut.endCardFrames);
    const facts = await videoFacts(probe, unfinished);
    if (facts.frames !== frames || facts.width !== video.width || facts.height !== video.height || !facts.hasSound) {
      throw new ShortsError(`The video came out wrong: ${facts.width} × ${facts.height}, ${facts.frames} of ${frames} frames, ${facts.hasSound ? 'with' : 'no'} sound.`);
    }
    const { loudness } = await loudnessOf(run, unfinished);
    const file = `${request.id}.mp4`;
    renameSync(unfinished, join(folder, file));
    log(`Video: ${join(folder, file)}, ${cut.totalSeconds} s, ${loudness} LUFS`);
    return {
      file,
      frames,
      loudness,
      shown: cut.shots.map(({ clip }, i) => ({ clip, text: shots[i].screenText })),
      credits: {
        footage: shots.map(({ clip }) => ({ ...clip.credit, license: clip.license })),
        music: `${track.title} by ${track.artist}`,
        hasAiVoice: false,
      },
      track,
    };
  },
};

export function readTracks(): Track[] {
  return z.array(Track).min(1).parse(JSON.parse(readFileSync(join(SHORTS, 'music.json'), 'utf8')));
}

/** Always the same track for the same short, so rendering it again changes nothing. */
export function chooseTrack(tracks: Track[], id: string): Track {
  const sum = [...id].reduce((total, letter) => (total * 31 + letter.charCodeAt(0)) % 1_000_003, 0);
  return tracks[sum % tracks.length];
}

/** Trims the track to the video, fades it in and out, and then sets its loudness, which takes two passes. */
export async function prepareMusic(run: RunFfmpeg, track: string, seconds: number, file: string): Promise<void> {
  const trimmed = file.replace(/\.wav$/, '-trimmed.wav');
  const { fadeInSeconds, fadeOutSeconds, loudness, peak, range } = music;
  const fades = `afade=t=in:d=${fadeInSeconds},afade=t=out:st=${seconds - fadeOutSeconds}:d=${fadeOutSeconds}`;
  // A track shorter than the video starts again.
  await run(['-stream_loop', '-1', '-i', track, '-map', '0:a:0', '-t', String(seconds), '-af', fades, '-ar', '48000', '-ac', '2', trimmed]);
  const now = await loudnessOf(run, trimmed);
  const measured = `measured_I=${now.loudness}:measured_TP=${now.peak}:measured_LRA=${now.range}:measured_thresh=${now.threshold}:offset=${now.offset}`;
  // It works at a higher rate inside, so the rate is set again after it.
  await run(['-i', trimmed, '-af', `loudnorm=I=${loudness}:TP=${peak}:LRA=${range}:${measured}:linear=true`, '-ar', '48000', file]);
}
