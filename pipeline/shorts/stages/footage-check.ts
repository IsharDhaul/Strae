// Stage 6 in PRD section 11: Gemini looks at three frames of each clip. A clip that fails is replaced
// by the next one on the shot's list, which includes the backup search. A place is only named on
// screen if the frames confirm it.

import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { z } from 'zod';

import { footageCheck } from '../config.ts';
import { ClipUnavailable, ShortsError, TopicDropped } from '../lib/errors.ts';
import { CROP, frameTimes, runFfmpeg, saveFrames } from '../lib/ffmpeg.ts';
import { fileExists, readJson, saveJson } from '../lib/files.ts';
import { askGemini, jsonOf, type GeminiAnswer } from '../lib/gemini.ts';
import { Tries } from '../lib/retry.ts';
import { clipKey, recentlyUsed } from '../lib/used-clips.ts';
import { checkRequest, checkRules } from '../prompts/footage-check.ts';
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
  confirmsPlace: z.boolean(),
  logos: z.boolean(),
  children: z.boolean(),
  clearFaces: z.boolean(),
  looksAiMade: z.boolean(),
  reason: z.string(),
});
export type Verdict = z.infer<typeof Verdict>;

/** One look at one clip. `problems` is empty for a clip that passed. */
export type ClipCheck = { shot: number; clip: string; url: string; problems: string[]; placeConfirmed: boolean; reason: string };
/** The words are null when the place they name could not be confirmed. */
export type CheckedShot = { seconds: number; clip: FoundClip; file: string; screenText: string | null; placeId: string | null };
export type FootageCheckResult = { shots: CheckedShot[]; checks: ClipCheck[] };

type Candidate = { clip: FoundClip; file: string };

export const footageCheckStage: Stage = {
  name: 'footage-check',
  async run(context): Promise<FootageCheckResult> {
    const { folder, request, log } = context;
    const { shotList, places } = readJson<ScriptResult>(join(folder, 'script.json'));
    const footage = readJson<FootageResult>(join(folder, 'footage.json'));
    const tries = new Tries(log, context.retryWaitMs);
    const checks: ClipCheck[] = [];
    const shots: CheckedShot[] = [];
    const failed: number[] = [];
    // Clips that no shot can use: taken, or wrong whatever the shot needs. Another short may have
    // used one since this short's footage was found.
    const gone = recentlyUsed(join(context.workFolder, 'used-clips.json'), request, context.now);

    for (const [index, { seconds, clip: first, options }] of footage.shots.entries()) {
      const { mustShow, screenText, placeId } = shotList.segments[index];
      const place = placeId === null ? null : places.find(({ id }) => id === placeId);
      if (place === undefined) throw new ShortsError(`Shot ${index + 1} names a place that is not in its script's list.`);
      const laterFirsts = footage.shots.slice(index + 1).map(({ clip }) => clipKey(clip));
      const others = options.filter((clip) => clipKey(clip) !== clipKey(first));
      // Another shot's first choice comes last, so it is only taken when nothing else fits.
      const isWanted = (clip: FoundClip) => Number(laterFirsts.includes(clipKey(clip)));
      others.sort((a, b) => isWanted(a) - isWanted(b));

      let accepted: Candidate | null = null;
      let unconfirmed: Candidate | null = null;
      let looked = 0;
      for (const clip of [first, ...others]) {
        if (accepted || looked === footageCheck.clipsPerShot) break;
        if (gone.has(clipKey(clip)) || !maySend(clip)) continue;
        const ask = checkRequest(mustShow, request.city, place?.name ?? null);
        const seen = await lookIfPossible(context, tries, clip, seconds, index + 1, ask);
        if (!seen) continue;
        looked += 1;
        const { file, verdict } = seen;
        const { problems, wrongForAll } = problemsOf(verdict);
        const placeConfirmed = place !== null && verdict.confirmsPlace;
        checks.push({ shot: index + 1, clip: clipKey(clip), url: clip.credit.url, problems, placeConfirmed, reason: verdict.reason });
        const result = problems.length > 0 ? `rejected: ${problems.join(', ')}` : place && !placeConfirmed ? `fits, but is not confirmed as ${place.name}` : 'accepted';
        log(`Shot ${index + 1}: ${clip.credit.url} ${result}. ${verdict.reason}`);

        if (wrongForAll) gone.add(clipKey(clip));
        if (problems.length > 0) continue;
        if (place && !placeConfirmed) unconfirmed ??= { clip, file };
        else accepted = { clip, file };
      }

      const chosen = accepted ?? unconfirmed;
      if (!chosen) {
        // The other shots are still looked at, so the person sees everything that is wrong at once.
        failed.push(index + 1);
        continue;
      }
      gone.add(clipKey(chosen.clip));
      if (!accepted) log(`Shot ${index + 1}: no clip is confirmed as ${place!.name}, so the shot loses its words.`);
      shots.push({ seconds, ...chosen, screenText: accepted ? screenText : null, placeId: accepted ? placeId : null });
    }

    if (failed.length > 0) {
      saveJson(join(folder, 'rejected-clips.json'), checks);
      throw new TopicDropped(`No clip passed the footage check for shot ${failed.join(' and shot ')}, so this topic is dropped. Try another one.`);
    }
    return { shots, checks };
  },
};

/** Checked again here because the footage may have been found under other settings. A missing mark counts as no. */
function maySend(clip: FoundClip): boolean {
  return footageCheck.plan === 'paid' || clip.noAiTraining === false;
}

/** Null when the clip can't be downloaded or read, so the next one is tried. */
async function lookIfPossible(context: StageContext, tries: Tries, clip: FoundClip, seconds: number, shot: number, ask: string) {
  try {
    const file = await downloadClip(context, tries, clip);
    return { file, verdict: await look(context, tries, { clip, file }, seconds, shot, ask) };
  } catch (error) {
    if (!(error instanceof ClipUnavailable)) throw error;
    context.log(`${clip.credit.url}: ${error.message}. Trying the next one.`);
    return null;
  }
}

/** Every answer is saved, so a run that stops at a limit doesn't ask the same thing again. */
async function look(context: StageContext, tries: Tries, { clip, file }: Candidate, seconds: number, shot: number, ask: string): Promise<Verdict> {
  const folder = join(context.folder, 'checks');
  mkdirSync(folder, { recursive: true });
  const name = `shot-${shot}-${clipKey(clip)}`;
  const savedFile = join(folder, `${name}.json`);
  // Everything that could change the answer. If any of it is different, the clip is looked at again.
  const asked = [footageCheck.name, footageCheck.thinking, checkRules, ask, CROP, frameTimes(seconds).join()].join('\n');
  if (fileExists(savedFile)) {
    const saved = readJson<{ asked: string; answer: GeminiAnswer }>(savedFile);
    const verdict = Verdict.safeParse(jsonOf(saved.answer));
    if (saved.asked === asked && verdict.success) return verdict.data;
  }

  const frames = await saveFrames(context.runFfmpeg ?? runFfmpeg, join(context.folder, file), seconds, folder, name);
  const pictures = frames.map((frame) => readFileSync(frame).toString('base64'));
  const { $schema: _, ...schema } = z.toJSONSchema(Verdict);
  for (;;) {
    const answer = await tries.call(() => askGemini(context, 'Gemini, footage check', { rules: checkRules, text: ask, pictures, schema }));
    const verdict = Verdict.safeParse(jsonOf(answer));
    if (verdict.success) {
      saveJson(savedFile, { asked, answer });
      return verdict.data;
    }
    if (!tries.take()) throw new ShortsError('Gemini did not answer all our questions about a clip, and no tries are left.');
    context.log('Gemini did not answer all our questions. Asking again.');
  }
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
