// Stage 8 in PRD section 11: draws the shots, their words and the ending with Remotion, then adds
// the music with FFmpeg at the loudness people expect from a video app.

import { copyFileSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';

import type { ShortCredits } from '../../../src/lib/shapes.ts';
import { music, video } from '../config.ts';
import { ClipUnavailable, ShortsError } from '../lib/errors.ts';
import { loudnessOf, runFfmpeg, runFfprobe, videoFacts, type RunFfmpeg } from '../lib/ffmpeg.ts';
import { readJson } from '../lib/files.ts';
import { MUSIC_FOLDER, trackFor, type Track } from '../lib/music.ts';
import { drawVideo } from '../lib/remotion.ts';
import { clipKey } from '../lib/used-clips.ts';
import type { ClipCredit } from '../sources/source.ts';
import { FONTS, type VideoProps } from '../template/layout.ts';
import type { CutResult } from './cut.ts';
import type { FootageCheckResult } from './footage-check.ts';
import type { ScriptResult } from './script.ts';
import type { Stage } from './stage.ts';

export type RenderResult = {
  /** Inside the short's folder. */
  file: string;
  frames: number;
  loudness: number;
  /** What is really in this video, so the final check notices when the other records change later. */
  shown: { clip: string; text: string | null }[];
  /** The city's name as drawn: on the first shot, or in the words of the switch. Missing in older shorts, which have none. */
  cityLabel?: string | null;
  /** What the app shows, with each clip's ID and license for our own records. */
  credits: Omit<ShortCredits, 'footage'> & { footage: (ClipCredit & { license: string })[] };
  track: Track;
};

const FONT_FOLDER = join(import.meta.dirname, '../../../assets/fonts');

export const renderStage: Stage = {
  name: 'render',
  async run(context): Promise<RenderResult> {
    const { folder, request, log, runFfmpeg: run = runFfmpeg, runFfprobe: probe = runFfprobe, drawVideo: draw = drawVideo } = context;
    const { shots, cityLabel } = readJson<FootageCheckResult>(join(folder, 'footage-check.json'));
    const cut = readJson<CutResult>(join(folder, 'cut.json'));
    const isStyled = cut.music !== undefined;
    if (!isStyled && shots.length !== cut.shots.length) throw new ShortsError('The cut has another number of shots than the footage check.');
    const checked = cut.shots.map(({ of }, i) => shots[of ?? i]);
    if (cut.shots.some(({ clip }, i) => !checked[i] || clip !== clipKey(checked[i].clip))) {
      throw new ShortsError('The cut was made from other clips. Delete cut.json from the folder of this short, and resume it.');
    }
    const musicFolder = context.musicFolder ?? MUSIC_FOLDER;
    const { mood, style } = readJson<ScriptResult>(join(folder, 'script.json'));
    const track = trackFor(request.id, mood ?? null, { workFolder: context.workFolder, musicFolder });

    if (cut.music && cut.music.file !== track.file) {
      throw new ShortsError('The cuts follow another track. Delete cut.json from the folder of this short, and resume it.');
    }
    const texts = cut.shots.map(({ text }, i) => (text === undefined ? checked[i].screenText : text));

    // Remotion only sees files in one folder, so everything it needs is copied there.
    const build = join(folder, 'build');
    const served = join(build, 'served');
    rmSync(served, { recursive: true, force: true });
    mkdirSync(served, { recursive: true });
    for (const font of Object.values(FONTS)) copyFileSync(join(FONT_FOLDER, font), join(served, font));
    const props: VideoProps = {
      shots: cut.shots.map(({ frames }, i) => ({ file: `shot-${i + 1}.mp4`, frames, text: texts[i] })),
      endCardFrames: cut.endCardFrames,
      // The switch says the city in large letters instead.
      cityLabel: style === 'switch' ? null : (cityLabel?.text ?? null),
      ...(cityLabel?.onLast ? { isLabelOnLast: true } : {}),
      ...(isStyled ? { isStyled } : {}),
    };
    cut.shots.forEach(({ file }, i) => copyFileSync(join(folder, file), join(served, props.shots[i].file)));

    const silent = join(build, 'silent.mp4');
    log('Drawing the video. The first time, this also downloads a browser.');
    await draw({ props, folder: served, bundleFolder: join(build, 'bundle'), file: silent });

    log(`Music, ${track.mood}: ${track.title} by ${track.artist}, ${track.url}`);
    const sound = join(build, 'music.wav');
    try {
      await prepareMusic(run, join(musicFolder, track.file), cut.totalSeconds, sound, cut.music?.start);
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
      shown: cut.shots.map(({ clip }, i) => ({ clip, text: texts[i] })),
      cityLabel: style === 'switch' ? texts.at(-1) : props.cityLabel,
      credits: {
        footage: shots.map(({ clip }) => ({ ...clip.credit, license: clip.license })),
        music: `${track.title} by ${track.artist}`,
        hasAiVoice: false,
      },
      track,
    };
  },
};

/** Takes the part of the track that goes with the video, fades it in and out, and then sets its loudness, which takes two passes. */
export async function prepareMusic(run: RunFfmpeg, track: string, seconds: number, file: string, start = 0): Promise<void> {
  const trimmed = file.replace(/\.wav$/, '-trimmed.wav');
  const { fadeInSeconds, fadeOutSeconds, loudness, peak, range } = music;
  const fades = `afade=t=in:d=${fadeInSeconds},afade=t=out:st=${seconds - fadeOutSeconds}:d=${fadeOutSeconds}`;
  // A track shorter than the video starts again.
  await run(['-stream_loop', '-1', '-i', track, '-map', '0:a:0', '-t', String(seconds), '-af', `atrim=start=${start.toFixed(3)}:duration=${seconds},asetpts=PTS-STARTPTS,${fades}`, '-ar', '48000', '-ac', '2', trimmed]);
  const now = await loudnessOf(run, trimmed);
  const measured = `measured_I=${now.loudness}:measured_TP=${now.peak}:measured_LRA=${now.range}:measured_thresh=${now.threshold}:offset=${now.offset}`;
  // It works at a higher rate inside, so the rate is set again after it.
  await run(['-i', trimmed, '-af', `loudnorm=I=${loudness}:TP=${peak}:LRA=${range}:${measured}:linear=true`, '-ar', '48000', file]);
}
