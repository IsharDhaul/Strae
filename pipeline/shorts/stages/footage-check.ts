// Stage 6 in PRD section 11: Gemini looks at three frames of each clip. A clip that fails is replaced
// by the next one on the shot's list, which includes the backup search. A place is only named on
// screen if the frames confirm it.

import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { z } from 'zod';

import { endCardSeconds, footage, footageCheck, shotSeconds, styles, video } from '../config.ts';
import { cityInText, cityLabelFor, hasProof, proofText, type CityLabel } from '../lib/city-label.ts';
import { ClipUnavailable, ShortsError, TopicDropped } from '../lib/errors.ts';
import { CLOSE_UPS, CROP, frameTimes, runFfmpeg, saveCloseUps, saveFrames } from '../lib/ffmpeg.ts';
import { fileExists, readJson, saveJson } from '../lib/files.ts';
import { askGemini, jsonOf, type GeminiAnswer } from '../lib/gemini.ts';
import { homeOf, isElsewhere } from '../lib/other-place.ts';
import { namesPlace, readPlaces, sightsOf } from '../lib/places.ts';
import { Tries } from '../lib/retry.ts';
import { clipKey, recentlyUsed } from '../lib/used-clips.ts';
import { checkRequest, checkRules, logoRequest, logoRules } from '../prompts/footage-check.ts';
import type { FoundClip } from '../sources/source.ts';
import { downloadClip, type FootageResult } from './footage.ts';
import type { ScriptResult } from './script.ts';
import type { Stage, StageContext } from './stage.ts';

/** In this order, so Gemini says what it sees before it judges. */
export const Verdict = z.object({
  seen: z.string(),
  landmarks: z.array(z.string()),
  showsShot: z.boolean(),
  couldBeCity: z.boolean(),
  recognizesCity: z.boolean(),
  cityClue: z.string(),
  confirmsPlace: z.boolean(),
  logos: z.boolean(),
  children: z.boolean(),
  clearFaces: z.boolean(),
  looksAiMade: z.boolean(),
  reason: z.string(),
});
export type Verdict = z.infer<typeof Verdict>;
/** The signs come first, so that Gemini has to look for them. */
export const LogoCheck = z.object({ signs: z.array(z.string()), logos: z.boolean(), reason: z.string() });

/** One look at one clip. `problems` is empty for a clip that passed. */
export type ClipCheck = { shot: number; clip: string; url: string; problems: string[]; placeConfirmed: boolean; reason: string; /** What Gemini recognized the city by. Missing in older shorts. */ citySeen?: string | null };
/** `shot` is its number in the script. The words are null when the place they name could not be confirmed. */
export type CheckedShot = { shot: number; seconds: number; clip: FoundClip; file: string; screenText: string | null; placeId: string | null };
/** A shot of the script that is not in the video, because no clip passed. */
export type LeftOut = { shot: number; reason: string };
export type FootageCheckResult = { shots: CheckedShot[]; leftOut: LeftOut[]; checks: ClipCheck[]; questions: string; /** Missing in older shorts. */ cityLabel?: CityLabel };

const answerShape = (shape: z.ZodType) => JSON.stringify(z.toJSONSchema(shape));
/** What every look has in common. */
const LOOK = [footageCheck.name, footageCheck.thinking, String(footageCheck.frameWidth), CROP, CLOSE_UPS];
/** Everything that decides what Gemini is asked, apart from the clip and the shot. */
export const QUESTION_PARTS = [
  ...LOOK, frameTimes(1).join(), checkRules, checkRequest('', '', null), logoRules, logoRequest, answerShape(Verdict), answerShape(LogoCheck),
];
/** Stands for the questions as they are now, so the final check can tell when a clip passed older, easier ones. */
export const QUESTIONS = createHash('sha256').update(QUESTION_PARTS.join('\n')).digest('hex').slice(0, 12);
/**
 * Older questions that were just as strict, so clips that passed them still count. The first is from
 * before Gemini was asked if it recognizes the city, which only decides the label. If a question gets
 * stricter, empty this list.
 */
export const STILL_GOOD_QUESTIONS = ['fb803ad77a30'];

type Candidate = { clip: FoundClip; file: string; placeConfirmed: boolean; proven: boolean };

export const footageCheckStage: Stage = {
  name: 'footage-check',
  async run(context): Promise<FootageCheckResult> {
    const { folder, request, log } = context;
    const { shotList, places, style } = readJson<ScriptResult>(join(folder, 'script.json'));
    const footageFound = readJson<FootageResult>(join(folder, 'footage.json'));
    const { area } = readPlaces(context.placesFolder, request.city, request.areaId);
    const home = homeOf(area, request.city);
    const sights = sightsOf(area);
    const textProof = (clip: FoundClip) => cityInText(clip, home, sights);
    const tries = new Tries(log, context.retryWaitMs);
    const checks: ClipCheck[] = [];
    const shots: CheckedShot[] = [];
    const failed: number[] = [];
    // Clips that no shot can use: taken, or wrong whatever the shot needs. Another short may have
    // used one since this short's footage was found.
    const gone = recentlyUsed(join(context.workFolder, 'used-clips.json'), request, context.now);

    for (const [index, { seconds, clip: first, options }] of footageFound.shots.entries()) {
      const { mustShow, screenText, placeId, clips: chosen = [] } = shotList.segments[index];
      const place = placeId === null ? null : places.find(({ id }) => id === placeId);
      if (place === undefined) throw new ShortsError(`Shot ${index + 1} names a place that is not in its script's list.`);
      const laterFirsts = footageFound.shots.slice(index + 1).map(({ clip }) => clipKey(clip));
      const others = options.filter((clip) => clipKey(clip) !== clipKey(first));
      // Another shot's first choice comes last, so it is only taken when nothing else fits.
      const isWanted = (clip: FoundClip) => Number(laterFirsts.includes(clipKey(clip)));
      others.sort((a, b) => isWanted(a) - isWanted(b));

      // Claude says that each of its own choices can fill the shot, so there the ones that name the place, and
      // then the city, go first. An older short has no list of them, and keeps its order.
      const isChosen = (clip: FoundClip) => chosen.includes(clipKey(clip)) && !isWanted(clip);
      const names = (clip: FoundClip) => Number(place !== null && namesPlace(clip.about, place.name)) * 2 + Number(textProof(clip) !== null);
      const inOrder = [first, ...others];
      const best = inOrder.filter(isChosen).sort((a, b) => names(b) - names(a));
      const queue = inOrder.map((clip) => (isChosen(clip) ? best.shift()! : clip));

      let found: Candidate | null = null;
      let looked = 0;
      for (const clip of queue) {
        const fits = found !== null && (place === null || found.placeConfirmed);
        if ((fits && found!.proven) || looked === footageCheck.clipsPerShot) break;
        if (gone.has(clipKey(clip)) || !maySend(clip)) continue;
        // The clip we have is right, and only lacks a proof. Another is worth a look only if its text has one
        // and no later shot wants it.
        if (fits && (textProof(clip) === null || isWanted(clip))) continue;
        // Free to find out. The footage of an older short was found before this was looked at.
        if (isElsewhere(clip.about, home)) {
          log(`Shot ${index + 1}: skipped ${clip.credit.url}, because its text names another place.`);
          continue;
        }
        const ask = checkRequest(mustShow, request.city, place?.name ?? null);
        const seen = await lookIfPossible(context, tries, clip, seconds, `shot-${index + 1}-${clipKey(clip)}`, ask);
        if (!seen) continue;
        looked += 1;
        const { file, verdict } = seen;
        const { problems, wrongForAll } = problemsOf(verdict);
        const placeConfirmed = place !== null && verdict.confirmsPlace;
        checks.push({ shot: index + 1, clip: clipKey(clip), url: clip.credit.url, problems, placeConfirmed, reason: verdict.reason, citySeen: citySeenIn(verdict) });
        const result = problems.length > 0 ? `rejected: ${problems.join(', ')}` : place && !placeConfirmed ? `fits, but is not confirmed as ${place.name}` : 'accepted';
        log(`Shot ${index + 1}: ${clip.credit.url} ${result}. ${verdict.reason}`);

        if (wrongForAll) gone.add(clipKey(clip));
        if (problems.length > 0) continue;
        const candidate = { clip, file, placeConfirmed, proven: hasProof({ seen: citySeenIn(verdict), text: textProof(clip) }) };
        if (!found || worth(candidate) > worth(found)) found = candidate;
      }

      if (!found) {
        // The other shots are still looked at, so the person sees everything that is wrong at once.
        failed.push(index + 1);
        continue;
      }
      const { clip, file, placeConfirmed } = found;
      const keepsWords = place === null || placeConfirmed;
      if (!keepsWords && (style === 'ranking' || style === 'pick')) {
        log(`Shot ${index + 1}: no clip is confirmed as ${place.name}, and this style needs words on every shot.`);
        failed.push(index + 1);
        continue;
      }
      gone.add(clipKey(clip));
      log(`Shot ${index + 1}: uses ${clip.credit.url}.`);
      if (!keepsWords) log(`Shot ${index + 1}: no clip is confirmed as ${place.name}, so the shot loses its words.`);
      shots.push({ shot: index + 1, seconds, clip, file, screenText: keepsWords ? screenText : null, placeId: keepsWords ? placeId : null });
    }

    if (style === 'pick') {
      // Half a question is no question.
      const partners = failed.map((shot) => (shot % 2 === 1 ? shot + 1 : shot - 1)).filter((shot) => !failed.includes(shot));
      failed.push(...partners);
      failed.sort((a, b) => a - b);
      shots.splice(0, shots.length, ...shots.filter(({ shot }) => !failed.includes(shot)));
      if (partners.length > 0) log(`Shot ${partners.join(' and shot ')} is left out too, because its other half is.`);
    }
    if (failed.length > 0) {
      saveJson(join(folder, 'rejected-clips.json'), checks);
      const problem = await problemWithRest(context, tries, shots, checks);
      if (problem !== null) {
        saveJson(join(folder, 'rejected-clips.json'), checks);
        throw new TopicDropped(`No clip passed the footage check for shot ${failed.join(' and shot ')}${problem}, so this topic is dropped. Try another one.`);
      }
      log(`Left out shot ${failed.join(' and shot ')}, because no clip passed. The video goes on with the rest.`);
    }
    const leftOut = failed.map((shot) => ({ shot, reason: style === 'pick' ? 'no clip passed the footage check for it or its other half' : 'no clip passed the footage check' }));
    const cityLabel = cityLabelFor({ shots, checks }, home, sights);
    if (style === 'switch' && cityLabel.text === null) {
      saveJson(join(folder, 'rejected-clips.json'), checks);
      throw new TopicDropped(`The switch says which city it is, and ${cityLabel.reason}, so this topic is dropped. Try it with another --style.`);
    }
    log(`City label: ${cityLabel.text ?? 'none'}, because ${cityLabel.reason}. ${cityLabel.proofs.map(proofText).join('. ')}.`);
    return { shots, leftOut, checks, questions: QUESTIONS, cityLabel };
  },
};

/** For choosing between clips that all passed. A confirmed place counts most, because the shot's words need it. */
function worth({ placeConfirmed, proven }: Candidate): number {
  return Number(placeConfirmed) * 2 + Number(proven);
}

/**
 * Whether the shots that passed can be a video without the others. If they are too short, they are
 * made longer, and then looked at again, because Gemini has only seen the shorter part.
 */
async function problemWithRest(context: StageContext, tries: Tries, shots: CheckedShot[], checks: ClipCheck[]): Promise<string | null> {
  if (shots.length === 0) return '';
  const { shotList, places, style } = readJson<ScriptResult>(join(context.folder, 'script.json'));
  if (style && shots.length < styles[style].keep) return `, and ${shots.length} shots are too few for the style ${style}`;
  // The switch gets its words from our code.
  if (style === 'switch') return null;
  if (!shots.some(({ screenText }) => screenText?.trim())) return ', and the other shots have no words';
  // The cut makes each style long enough, from the part that was looked at.
  if (style) return null;
  const total = shots.reduce((sum, { seconds }) => sum + seconds, endCardSeconds);
  if (total >= video.minSeconds) return null;

  const seconds = shotSeconds[shots.length];
  for (const one of shots) {
    const { shot, clip, placeId } = one;
    if (clip.seconds < seconds + footage.spareSeconds) return `, and the clip of shot ${shot} is too short to fill the video`;
    const place = places.find(({ id }) => id === placeId);
    const ask = checkRequest(shotList.segments[shot - 1].mustShow, context.request.city, place?.name ?? null);
    const seen = await lookIfPossible(context, tries, clip, seconds, `shot-${shot}-${clipKey(clip)}-longer`, ask);
    if (!seen) return `, and the clip of shot ${shot} can't be read`;
    const { verdict } = seen;
    const { problems } = problemsOf(verdict);
    const placeConfirmed = place !== undefined && verdict.confirmsPlace;
    checks.push({ shot, clip: clipKey(clip), url: clip.credit.url, problems, placeConfirmed, reason: verdict.reason, citySeen: citySeenIn(verdict) });
    const isRight = problems.length === 0 && (!place || placeConfirmed);
    context.log(`Shot ${shot}, now ${seconds} s: ${clip.credit.url} ${isRight ? 'accepted' : 'rejected'}. ${verdict.reason}`);
    if (!isRight) return `, and the clip of shot ${shot} is not right for its whole new length`;
    one.seconds = seconds;
  }
  return null;
}

/** Checked again here because the footage may have been found under other settings. A missing mark counts as no. */
function maySend(clip: FoundClip): boolean {
  return footageCheck.plan === 'paid' || clip.noAiTraining === false;
}

/** Null when the clip can't be downloaded or read, so the next one is tried. */
async function lookIfPossible(context: StageContext, tries: Tries, clip: FoundClip, seconds: number, name: string, ask: string) {
  try {
    const file = await downloadClip(context, tries, clip);
    return { file, verdict: await look(context, tries, file, seconds, name, ask) };
  } catch (error) {
    if (!(error instanceof ClipUnavailable)) throw error;
    context.log(`${clip.credit.url}: ${error.message}. Trying the next one.`);
    return null;
  }
}

/** Looks at the whole frames. A clip that passes gets a closer look for logos, because small and dark ones are missed. */
async function look(context: StageContext, tries: Tries, file: string, seconds: number, name: string, ask: string): Promise<Verdict> {
  const run = context.runFfmpeg ?? runFfmpeg;
  const folder = join(context.folder, 'checks');
  mkdirSync(folder, { recursive: true });
  const clipFile = join(context.folder, file);
  const about = { context, tries, seconds, folder };

  const verdict = await askOnce(about, name, Verdict, checkRules, ask, () => saveFrames(run, clipFile, seconds, folder, name));
  if (problemsOf(verdict).problems.length > 0) return verdict;
  const closer = await askOnce(about, `${name}-logos`, LogoCheck, logoRules, logoRequest, () => saveCloseUps(run, clipFile, seconds, folder, name));
  return closer.logos ? { ...verdict, logos: true, reason: closer.reason } : verdict;
}

type Asking = { context: StageContext; tries: Tries; seconds: number; folder: string };

/** Every answer is saved, so a run that stops at a limit doesn't ask the same thing again. */
async function askOnce<T>(
  { context, tries, seconds, folder }: Asking,
  name: string,
  shape: z.ZodType<T>,
  rules: string,
  ask: string,
  savePictures: () => Promise<string[]>,
): Promise<T> {
  const savedFile = join(folder, `${name}.json`);
  // Everything that could change the answer. If any of it is different, the clip is looked at again.
  const asked = [...LOOK, frameTimes(seconds).join(), rules, ask, answerShape(shape)].join('\n');
  if (fileExists(savedFile)) {
    const saved = readJson<{ asked: string; answer: GeminiAnswer }>(savedFile);
    const checked = shape.safeParse(jsonOf(saved.answer));
    if (saved.asked === asked && checked.success) return checked.data;
  }

  const pictures = (await savePictures()).map((picture) => readFileSync(picture).toString('base64'));
  const { $schema: _, ...schema } = z.toJSONSchema(shape);
  for (;;) {
    const answer = await tries.call(() => askGemini(context, 'Gemini, footage check', { rules, text: ask, pictures, schema }));
    const checked = shape.safeParse(jsonOf(answer));
    if (checked.success) {
      saveJson(savedFile, { asked, answer });
      return checked.data;
    }
    if (!tries.take()) throw new ShortsError('Gemini did not answer all our questions about a clip, and no tries are left.');
    context.log('Gemini did not answer all our questions. Asking again.');
  }
}

/** "Could be this city" is not enough, and neither is a clue without a landmark that Gemini can name. */
export function citySeenIn({ couldBeCity, recognizesCity, cityClue, landmarks }: Verdict): string | null {
  const named = landmarks.filter((name) => name.trim());
  return couldBeCity && recognizesCity && named.length > 0 ? cityClue.trim() || named.join(', ') : null;
}

/** What is wrong with a clip, and whether that is so for every shot. */
export function problemsOf(verdict: Verdict): { problems: string[]; wrongForAll: boolean } {
  const always = [
    !verdict.couldBeCity && 'could not be this city',
    verdict.logos && 'shows a logo or advert',
    verdict.children && 'shows a child',
    verdict.clearFaces && 'shows a clear face',
    verdict.looksAiMade && 'looks AI-made',
  ].filter((problem) => problem !== false);
  return { problems: [...(verdict.showsShot ? [] : ['does not show what the shot needs']), ...always], wrongForAll: always.length > 0 };
}
