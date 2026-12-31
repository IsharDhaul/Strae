// Stage 9 in PRD section 11: checks the finished file and its records. A short that fails anything is
// held back with every reason, and no check can be skipped. "Captions match the narration" is left
// out, because a quick clip has no narration.

import { rmSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { finalCheck, music, video } from '../config.ts';
import { cityLabelFor, hasProof, labelProblems, lastLook, proofText } from '../lib/city-label.ts';
import { ShortsError } from '../lib/errors.ts';
import { loudnessOf, runFfmpeg, runFfprobe, videoFacts, type RunFfmpeg, type VideoFacts } from '../lib/ffmpeg.ts';
import { fileExists, readJson, saveJson } from '../lib/files.ts';
import { OLD_MOOD, readTracks, type Mood, type Track } from '../lib/music.ts';
import { lookalikesFor, timelineOf, wordsOver, type Wording } from '../lib/styles.ts';
import { homeOf, type Home } from '../lib/other-place.ts';
import { readPlaces, sightsOf } from '../lib/places.ts';
import { clipKey } from '../lib/used-clips.ts';
import type { ShotList } from '../schema.ts';
import { shade, smallWordmark } from '../template/layout.ts';
import type { CutResult } from './cut.ts';
import { QUESTIONS, STILL_GOOD_QUESTIONS, type FootageCheckResult } from './footage-check.ts';
import type { RenderResult } from './render.ts';
import { hookProblems, quickClipProblems, type ScriptResult } from './script.ts';
import type { Stage } from './stage.ts';

/** `problems` is empty for a check that passed. `found` is what was measured. */
export type Check = { name: string; found: string; problems: string[] };
/** `lookAt` is what a person should check by eye. It never fails a short. */
export type FinalCheckResult = { checks: Check[]; lookAt: string[] };

/** A person puts this in a short's folder to say it must never go out: `{ "reason": "…" }`. */
export const BLOCKED = 'not-for-publishing.json';
const HELD_BACK = 'held-back.json';

export const finalCheckStage: Stage = {
  name: 'final-check',
  // A person can block a short after it passed, and the footage questions can change.
  runsAgain: true,
  async run(context): Promise<FinalCheckResult> {
    // An old result must not stay behind if this look fails or stops halfway.
    for (const old of ['final-check.json', HELD_BACK]) rmSync(join(context.folder, old), { force: true });
    const { folder, request, log, runFfmpeg: run = runFfmpeg, runFfprobe: probe = runFfprobe } = context;
    const { shotList, places, mood, style, notCity = null, hook } = readJson<ScriptResult>(join(folder, 'script.json'));
    const footage = readFootageCheck(join(folder, 'footage-check.json'));
    const cut = readJson<CutResult>(join(folder, 'cut.json'));
    const render = readJson<RenderResult>(join(folder, 'render.json'));
    const file = join(folder, render.file);
    if (!fileExists(file)) throw new ShortsError('The finished video is missing. Delete render.json from its folder and resume it.');
    const wording = style ? { style, notCity, hook, city: footage.cityLabel?.text ?? request.city } : undefined;
    const segments = cut.shots.map((shot) => join(folder, shot.file));
    const shotFrames = cut.shots.reduce((sum, { frames }) => sum + frames, 0);
    const saved = readPlaces(context.placesFolder, request.city, request.areaId);
    const [home, sights] = [homeOf(saved.area, request.city), sightsOf(saved.area)];
    const placeIds = new Set(saved.places.map(({ overtureId }) => overtureId));

    const checks = await Promise.all([
      measured('Shape and length', videoFacts(probe, file).then((facts) => shapeCheck(facts, shotFrames + cut.endCardFrames))),
      sizeCheck(statSync(file).size),
      measured('Loudness', loudnessOf(run, file).then(({ loudness }) => loudnessCheck(loudness))),
      measured('Black or frozen picture', stillsOf(run, file, shotFrames).then(blackAndFrozenCheck)),
      measured('Blank picture', Promise.all(cut.shots.map(({ frames }, i) => flattestFrame(run, segments[i], frames))).then(blankCheck)),
      measured('Same shots as were cut', likeness(run, file, segments, shotFrames).then(sameShotsCheck)),
      style
        ? measured('Wordmark', wordmarkChange(run, file, segments, shotFrames).then(wordmarkCheck))
        : measured('End card', endCardLight(run, file, shotFrames + Math.floor(cut.endCardFrames / 2)).then(endCardCheck)),
      recordsCheck(footage, cut, render, wording),
      scriptShotsCheck(shotList, footage),
      footageCheckedCheck(footage),
      repeatCheck(footage),
      placesCheck(shotList, footage, placeIds),
      cityLabelCheck(footage, render, home, sights),
      factsCheck(shotList, footage, places, wording),
      licenseCheck(footage, render, readTracks()),
      moodCheck(mood ?? OLD_MOOD, render, readTracks()),
      blockedCheck(blockIn(folder)),
    ]);

    for (const { name, found, problems } of checks) log(`${problems.length === 0 ? 'PASS' : 'FAIL'}  ${name}: ${problems.join('; ') || found}`);
    const failed = checks.filter(({ problems }) => problems.length > 0);
    const lookAt = unprovenClips(footage, home, sights);
    log(lookAt.length === 0 ? 'Check by eye: every clip has a proof of the city.' : `Check by eye:\n${lookAt.map((line) => `  - ${line}`).join('\n')}`);
    if (failed.length > 0) {
      saveJson(join(folder, HELD_BACK), { checks, lookAt });
      throw new ShortsError(`This short is held back. It failed: ${failed.map(({ name }) => name).join(', ')}. The reasons are in ${HELD_BACK}.`);
    }
    if (!render.cityLabel && cityLabelFor(footage, home, sights, footage.cityLabel?.onLast).text !== null) {
      log(`This video has no city label, but it could have one now. To make it again, delete footage-check.json, cut.json and render.json from its folder and resume it. That may ask Gemini about more clips.`);
    }
    return { checks, lookAt };
  },
};

/** Shorts from before a shot could be left out have every shot, in order. */
export function readFootageCheck(file: string): FootageCheckResult {
  const saved = readJson<FootageCheckResult>(file);
  return { ...saved, leftOut: saved.leftOut ?? [], shots: saved.shots.map((shot, i) => ({ ...shot, shot: shot.shot ?? i + 1 })) };
}

const check = (name: string, found: string, problems: (string | false)[]): Check => ({
  name,
  found,
  problems: problems.filter((problem) => problem !== false),
});

/** A video that can't be measured fails that check, and the others still run. */
async function measured(name: string, looking: Promise<Check>): Promise<Check> {
  try {
    return await looking;
  } catch (error) {
    if (!(error instanceof ShortsError)) throw error;
    return check(name, '', [error.message]);
  }
}

export function shapeCheck({ width, height, fps, frames, startsAt, isHdr, hasSound }: VideoFacts, expected: number): Check {
  const seconds = frames / video.fps;
  return check('Shape and length', `${width} × ${height}, ${fps} frames a second, ${seconds} s`, [
    (width !== video.width || height !== video.height) && `it is ${width} × ${height}`,
    fps !== video.fps && `it has ${fps} frames a second`,
    (seconds < video.minSeconds || seconds > video.maxSeconds) && `it lasts ${seconds} s`,
    frames !== expected && `it has ${frames} frames instead of ${expected}`,
    startsAt !== 0 && `the picture starts ${startsAt} s late`,
    isHdr && 'it is HDR video',
    !hasSound && 'it has no sound',
  ]);
}

export function sizeCheck(bytes: number): Check {
  const size = `${(bytes / 1_000_000).toFixed(1)} MB`;
  return check('File size', size, [bytes > finalCheck.maxBytes && `it is ${size}`, bytes === 0 && 'it is empty']);
}

export function loudnessCheck(loudness: number): Check {
  const isOff = Math.abs(loudness - music.loudness) > finalCheck.loudnessSpread;
  return check('Loudness', `${loudness} LUFS`, [isOff && `it is ${loudness} LUFS instead of about ${music.loudness}`]);
}

type Stills = { black: string[]; frozen: string[] };

/** The end card is still and nearly black on purpose, so only the shots are looked at. */
async function stillsOf(run: RunFfmpeg, file: string, shotFrames: number): Promise<Stills> {
  // Words take up some of a black frame, so it counts as black when nine tenths of it is.
  const filter = `trim=end_frame=${shotFrames},blackdetect=d=0:pix_th=${finalCheck.blackLevel}:pic_th=0.9,freezedetect=n=-60dB:d=${finalCheck.frozenSeconds},signalstats,metadata=print`;
  const said = await run(['-v', 'info', '-nostats', '-i', file, '-map', '0:v:0', '-vf', filter, '-f', 'null', '-']);
  // Finding nothing only counts if FFmpeg really looked at every frame.
  valuesOf(said, 'YAVG', shotFrames);
  const times = (pattern: RegExp) => [...said.matchAll(pattern)].map(([, time]) => time);
  return { black: times(/black_start:\s*([\d.]+)/g), frozen: times(/freeze_start:\s*([\d.]+)/g) };
}

export function blackAndFrozenCheck({ black, frozen }: Stills): Check {
  return check('Black or frozen picture', 'none', [
    black.length > 0 && `black at ${black.join(', ')} s`,
    frozen.length > 0 && `frozen from ${frozen.join(', ')} s`,
  ]);
}

/** How far the dark and light parts of a shot's flattest frame are apart. Measured before words are added. */
async function flattestFrame(run: RunFfmpeg, segment: string, frames: number): Promise<number> {
  const said = await run(['-v', 'info', '-nostats', '-i', segment, '-vf', 'signalstats,metadata=print', '-f', 'null', '-']);
  const [low, high] = [valuesOf(said, 'YLOW', frames), valuesOf(said, 'YHIGH', frames)];
  return Math.min(...low.map((value, i) => high[i] - value));
}

export function blankCheck(flattest: number[]): Check {
  return check(
    'Blank picture',
    'none',
    flattest.map((spread, i) => !(spread >= finalCheck.minSpread) && `shot ${i + 1} has a frame of one flat color`),
  );
}

type Likeness = { worst: number; darkest: number };

/**
 * Compares the finished shots with the shots that were cut. The top has no words or shade, so it must
 * look the same. The rest may only be darker by as much as the shade makes it.
 */
export async function likeness(run: RunFfmpeg, file: string, segments: string[], shotFrames: number): Promise<Likeness> {
  const top = `crop=${video.width}:${finalCheck.wordlessTop}:0:0`;
  const inputs = segments.map((_, i) => `[${i + 1}:v]`).join('');
  const darkest = `format=gray,lut=y='val*${(1 - shade).toFixed(2)}'`;
  // Frames are matched by number. Joining many shots rounds their times, and FFmpeg would then count one twice.
  const byNumber = `settb=1/${video.fps},setpts=N`;
  const filter = [
    `${inputs}concat=n=${segments.length}:v=1,${byNumber},split[cut1][cut2]`,
    `[0:v]trim=end_frame=${shotFrames},${byNumber},split[done1][done2]`,
    `[cut1]${top}[cutTop];[done1]${top}[doneTop];[doneTop][cutTop]psnr[top]`,
    // What is left is only where the finished shot is darker than the shade could make it.
    `[cut2]${darkest}[least];[done2]format=gray[shown];[least][shown]blend=all_mode=subtract,signalstats,metadata=print[out]`,
  ].join(';');
  const said = await run(['-v', 'info', '-nostats', ...[file, ...segments].flatMap((input) => ['-i', input]), '-lavfi', filter, '-map', '[top]', '-map', '[out]', '-f', 'null', '-']);
  const worst = /PSNR .*\bmin:(inf|[\d.]+)/.exec(said)?.[1];
  return { worst: worst === 'inf' ? Infinity : Number(worst), darkest: Math.max(...valuesOf(said, 'YAVG', shotFrames)) };
}

export function sameShotsCheck({ worst, darkest }: Likeness): Check {
  const isSame = worst >= finalCheck.minLikeness;
  return check('Same shots as were cut', `at least ${worst} dB alike`, [
    !isSame && 'a frame is not from the shots that were cut',
    !(darkest <= finalCheck.maxDarker) && 'part of a frame is much darker than it should be',
  ]);
}

type Light = { middle: number; around: number };

/** The brightest spot in the middle of the end card, where the wordmark is, and above it. */
async function endCardLight(run: RunFfmpeg, file: string, frame: number): Promise<Light> {
  const brightest = async (area: string) => {
    const filter = `select='eq(n,${frame})',crop=${area},signalstats,metadata=print`;
    const said = await run(['-v', 'info', '-nostats', '-i', file, '-map', '0:v:0', '-vf', filter, '-f', 'null', '-']);
    return valuesOf(said, 'YMAX', 1)[0];
  };
  const [middle, around] = await Promise.all([brightest('500:260:290:830'), brightest('1080:700:0:0')]);
  return { middle, around };
}

export function endCardCheck({ middle, around }: Light): Check {
  return check('End card', 'the wordmark is there', [middle < 180 && 'the wordmark is missing', around > 60 && 'something else is on it']);
}

/** How much brighter the brightest spot of the small wordmark's place got in the last frame. It is drawn over a clip, so the clip alone could be bright there. */
async function wordmarkChange(run: RunFfmpeg, file: string, segments: string[], shotFrames: number): Promise<{ changed: number }> {
  const { bottom, line } = smallWordmark;
  const area = `crop=300:${line}:${(video.width - 300) / 2}:${bottom - line},format=gray`;
  const inputs = segments.map((_, i) => `[${i + 1}:v]`).join('');
  const last = `select='eq(n,${shotFrames - 1})',setpts=0`;
  const filter = `${inputs}concat=n=${segments.length}:v=1,${last},${area}[clip];[0:v]${last},${area}[done];[done][clip]blend=all_mode=difference,signalstats,metadata=print[out]`;
  const said = await run(['-v', 'info', '-nostats', ...[file, ...segments].flatMap((input) => ['-i', input]), '-lavfi', filter, '-map', '[out]', '-f', 'null', '-']);
  return { changed: valuesOf(said, 'YMAX', 1)[0] };
}

export function wordmarkCheck({ changed }: { changed: number }): Check {
  return check('Wordmark', 'something is drawn where the wordmark goes', [!(changed >= finalCheck.wordmarkChange) && 'the wordmark is missing']);
}

/** One value for each frame. A missing one would look like a pass, so then the check fails. */
export function valuesOf(said: string, name: string, frames: number): number[] {
  // Tiny values come as 2.4e-05.
  const values = [...said.matchAll(new RegExp(`signalstats\\.${name}=(\\S+)`, 'g'))].map(([, value]) => Number(value));
  if (values.length !== frames || !values.every(Number.isFinite)) throw new ShortsError(`FFmpeg measured ${values.length} of ${frames} frames`);
  return values;
}

/** Without this, an old video could pass with the newer records of other clips or words. */
export function recordsCheck({ shots }: FootageCheckResult, cut: CutResult, { shown }: RenderResult, wording?: Wording): Check {
  const name = 'Records match the video';
  if (!shown) return check(name, '', ['it was made before we recorded which clips and words are in a video']);
  if (wording) {
    // Worked out again from what was checked, not read from the cut.
    const timeline = timelineOf(wording.style, shots.length);
    const words = wordsOver(timeline, wording, shots.map(({ screenText }) => screenText));
    return check(name, 'the clips and words are the ones that were checked', [
      (shown.length !== words.length || cut.shots.length !== words.length) && 'the video has another number of pictures than its style',
      ...timeline.pictures.flatMap(({ shot }, i) => [
        (shown[i]?.clip !== clipKey(shots[shot].clip) || cut.shots[i]?.clip !== clipKey(shots[shot].clip)) && `picture ${i + 1} is another clip than the one that was checked`,
        shown[i]?.text !== words[i] && `picture ${i + 1} shows other words than its record`,
      ]),
    ]);
  }
  return check(name, 'the clips and words are the ones that were checked', [
    (shown.length !== shots.length || cut.shots.length !== shots.length) && 'the video has another number of shots',
    ...shots.flatMap(({ clip, screenText }, i) => [
      (shown[i]?.clip !== clipKey(clip) || cut.shots[i]?.clip !== clipKey(clip)) && `shot ${i + 1} is another clip than the one that was checked`,
      shown[i]?.text !== screenText && `shot ${i + 1} shows other words than its record`,
    ]),
  ]);
}

/** The record of what Gemini found. This doesn't ask Gemini again. */
export function footageCheckedCheck(footage: FootageCheckResult): Check {
  const { shots, questions } = footage;
  return check('Footage was checked', `${shots.length} clips passed`, [
    ![QUESTIONS, ...STILL_GOOD_QUESTIONS].includes(questions) && 'the clips were checked with older questions. Delete footage-check.json, cut.json and render.json, and resume it to check them again',
    ...shots.map((one) => {
      const seen = lastLook(footage, one);
      if (!seen) return `shot ${one.shot} has no footage check`;
      return seen.problems.length > 0 && `shot ${one.shot} ${seen.problems.join(', ')}`;
    }),
  ]);
}

export function repeatCheck({ shots }: FootageCheckResult): Check {
  const keys = shots.map(({ clip }) => clipKey(clip));
  const repeated = keys.filter((key, i) => keys.indexOf(key) !== i);
  return check('No clip used twice', `${keys.length} different clips`, repeated.map((key) => `${key} is used twice`));
}

/** Every named place is one of ours, and the frames confirmed it. */
export function placesCheck({ segments }: ShotList, footage: FootageCheckResult, placeIds: Set<string>): Check {
  const { shots } = footage;
  const named = shots.filter(({ placeId }) => placeId !== null).length;
  return check('Named places', `${named} named, in our places and confirmed`, [
    ...shots.flatMap((one) => {
      const { shot, placeId, screenText } = one;
      const script = segments[shot - 1];
      const seen = lastLook(footage, one);
      return [
        screenText !== null && screenText !== script?.screenText && `shot ${shot} has other words than the script`,
        // Without its place, a line that names one would look harmless to the other checks.
        screenText !== null && placeId !== (script?.placeId ?? null) && `shot ${shot} lost the ID of its place`,
        placeId !== null && !placeIds.has(placeId) && `the place in shot ${shot} is not in our places`,
        placeId !== null && !seen?.placeConfirmed && `the place in shot ${shot} was not confirmed`,
      ];
    }),
  ]);
}

/** The clips that could be of another city, for a person to look at. */
export function unprovenClips(footage: FootageCheckResult, home: Home, sights: string[]): string[] {
  return cityLabelFor(footage, home, sights, footage.cityLabel?.onLast).proofs.flatMap((proof, i) =>
    hasProof(proof) ? [] : [`Shot ${proof.shot}, ${footage.shots[i].clip.credit.url}: no proof that it is ${home.city}`],
  );
}

/** The city's name is only on screen if the shot it is on and more than half of the clips are proven to be of it. Shorts from before the label have none saved and none drawn. */
export function cityLabelCheck(footage: FootageCheckResult, { cityLabel: drawn = null }: RenderResult, home: Home, sights: string[]): Check {
  const saved = footage.cityLabel;
  const expected = saved ? cityLabelFor(footage, home, sights, footage.cityLabel?.onLast) : null;
  const found = saved ? `${saved.text ?? `none, because ${saved.reason}`}. ${saved.proofs.map(proofText).join('. ')}` : 'none, from before there was a label';
  return check('City label', found, [
    drawn !== (saved?.text ?? null) && `the video shows ${drawn ?? 'no city'}, and its record says ${saved?.text ?? 'none'}`,
    ...(saved && expected ? labelProblems(saved, expected) : []),
  ]);
}

/** Every shot of the script is in the video once, in order, or left out for a reason. */
export function scriptShotsCheck({ segments }: ShotList, { shots, leftOut }: FootageCheckResult): Check {
  const used = shots.map(({ shot }) => shot);
  const isInOrder = used.every((shot, i) => shot <= segments.length && (i === 0 ? shot >= 1 : shot > used[i - 1]));
  const found = leftOut.length === 0 ? 'every shot is there' : leftOut.map(({ shot, reason }) => `shot ${shot} is left out: ${reason}`).join('; ');
  return check('Shots of the script', found, [
    shots.length === 0 && 'the video has no shots',
    !isInOrder && 'the shots are not the ones in the script, in order',
    ...segments.map((_, i) => {
      const reason = leftOut.find(({ shot }) => shot === i + 1)?.reason;
      if (used.includes(i + 1)) return reason !== undefined && `shot ${i + 1} is in the video and also left out`;
      return !reason?.trim() && `shot ${i + 1} is missing without a reason`;
    }),
  ]);
}

/** The same rules the script had to pass, on the words left after the footage check. recordsCheck makes sure the video has the same ones. */
export function factsCheck(shotList: ShotList, { shots, cityLabel }: FootageCheckResult, places: ScriptResult['places'], wording?: Wording): Check {
  // A shot that isn't in the script is reported by scriptShotsCheck.
  const segments = shots.filter(({ shot }) => shotList.segments[shot - 1]).map(({ shot, screenText, placeId }) => ({ ...shotList.segments[shot - 1], screenText, placeId }));
  return check('No facts stated', 'no numbers, claims or voice', [
    // The reveal can do with only the city's name.
    wording?.style !== 'switch' && !(wording?.style === 'reveal' && cityLabel?.text) && !segments.some(({ screenText }) => screenText?.trim()) && 'the video has no words',
    // It is the one place we name without an ID, so it has to come from our own list.
    wording?.style === 'switch' && !lookalikesFor(wording.city).includes(wording.notCity ?? '') && `"${wording.notCity}" is not on our list of places a city can be taken for`,
    ...quickClipProblems({ ...shotList, segments }, places, wording?.style),
    ...hookProblems(wording?.hook ?? null, wording?.style, places, shotList.city),
  ]);
}

export function licenseCheck({ shots }: FootageCheckResult, { credits, track }: RenderResult, tracks: Track[]): Check {
  const isLink = (text: string | undefined) => /^https:\/\/\S+$/.test(text ?? '');
  const ours = tracks.find(({ file }) => file === track.file);
  return check('Licenses', `${shots.length} clips and 1 music track on record`, [
    ...shots.map(({ clip }, i) => {
      const credit = credits.footage[i];
      const isWhole = credit?.id === clip.credit.id && Boolean(credit.author.trim()) && isLink(credit.url) && isLink(credit.license);
      return !isWhole && `shot ${i + 1} has no whole license record`;
    }),
    credits.footage.length > shots.length && 'a clip is credited that is not in the video',
    (!ours || !isLink(track.url) || track.license !== ours.license || track.url !== ours.url) && 'the music is not in music.json',
    credits.music !== `${track.title} by ${track.artist}` && 'the music has no credit',
  ]);
}

/** The mood is read from music.json, which is where a person corrects it. */
export function moodCheck(mood: Mood, { track }: RenderResult, tracks: Track[]): Check {
  const ours = tracks.find(({ file }) => file === track.file);
  return check('Music fits the mood', `the music is ${mood}`, [ours?.mood !== mood && `the short is ${mood}, and its music is ${ours?.mood ?? 'not in music.json'}`]);
}

/** The file being there is enough. If it can't be read, the short is blocked all the same. */
function blockIn(folder: string): { reason?: string } | null {
  const file = join(folder, BLOCKED);
  if (!fileExists(file)) return null;
  try {
    return readJson<{ reason?: string } | null>(file) ?? {};
  } catch {
    return {};
  }
}

export function blockedCheck(block: { reason?: string } | null): Check {
  return check('Not blocked by a person', 'not blocked', [block !== null && (block.reason || 'someone marked it as not for publishing')]);
}
