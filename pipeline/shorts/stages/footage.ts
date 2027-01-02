// Stage 5 in PRD section 11: finds stock clips for each shot and downloads the best one. The rest
// stay on a list, so the footage check can move on when a clip turns out wrong.

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import { footage, shotSeconds, styles } from '../config.ts';
import { canUse } from '../lib/clip-list.ts';
import { downloadVideo } from '../lib/download.ts';
import { ClipUnavailable, ShortsError } from '../lib/errors.ts';
import { readJson } from '../lib/files.ts';
import { homeOf, isElsewhere } from '../lib/other-place.ts';
import { namesIt, namesPlace, readPlaces, wordsOf } from '../lib/places.ts';
import { Tries } from '../lib/retry.ts';
import { clipKey, recentlyUsed } from '../lib/used-clips.ts';
import { searchPixabay } from '../sources/pixabay.ts';
import type { FoundClip } from '../sources/source.ts';
import type { ScriptResult } from './script.ts';
import type { Stage, StageContext } from './stage.ts';

/** `clip` is one of `options`. Its file is in the short's folder. */
export type ShotFootage = { seconds: number; clip: FoundClip; file: string; options: FoundClip[] };
export type FootageResult = { shots: ShotFootage[] };

export const footageStage: Stage = {
  name: 'footage',
  async run(context): Promise<FootageResult> {
    const { request, folder, workFolder, fetch, now, log } = context;
    const { shotList, places, clips = [], style } = readJson<ScriptResult>(join(folder, 'script.json'));
    const home = homeOf(readPlaces(context.placesFolder, request.city, request.areaId).area, request.city);
    const tries = new Tries(log, context.retryWaitMs);
    const search = { env: context.env, fetch, now, cacheFolder: join(workFolder, 'searches') };
    const find = (query: string) => tries.call(() => searchPixabay(query, search));

    const seconds = style ? styles[style].seconds : shotSeconds[shotList.segments.length];
    const used = recentlyUsed(join(workFolder, 'used-clips.json'), request, now);
    const elsewhere = new Set<string>();
    const isRight = (clip: FoundClip) => {
      if (!canUse(clip, seconds, used)) return false;
      if (!isElsewhere(clip.about, home)) return true;
      elsewhere.add(clipKey(clip));
      return false;
    };

    let optionsPerShot: FoundClip[][] = [];
    for (const { query, backupQuery, placeId, clips: chosen = [] } of shotList.segments) {
      const names = { place: places.find(({ id }) => id === placeId)?.name ?? null, city: request.city };
      const first = rankClips((await find(query)).filter(isRight), query, names);
      const backup = rankClips((await find(backupQuery)).filter(isRight), backupQuery, names);
      const listed = chosen.flatMap((key) => clips.find((clip) => clipKey(clip) === key) ?? []).filter(isRight);
      const namesOurs = (clip: FoundClip) => Number(names.place !== null && namesPlace(clip.about, names.place));
      optionsPerShot.push(chosenFirst(listed.sort((a, b) => namesOurs(b) - namesOurs(a)), mixClips(first, backup)));
    }
    if (elsewhere.size > 0) log(`Skipped ${elsewhere.size} clips whose text names another city or country.`);

    mkdirSync(join(folder, 'raw'), { recursive: true });
    // Every round either finishes or takes one clip off the lists, so this ends.
    for (;;) {
      const chosen = chooseClips(optionsPerShot);
      const missing = await downloadAll(context, tries, chosen);
      if (!missing) {
        chosen.forEach((clip, i) => log(`Shot ${i + 1}: ${clip.credit.url} (${optionsPerShot[i].length} to choose from)`));
        return { shots: chosen.map((clip, i) => ({ seconds, clip, file: fileOf(clip), options: optionsPerShot[i] })) };
      }
      optionsPerShot = optionsPerShot.map((options) => options.filter((clip) => clipKey(clip) !== clipKey(missing)));
    }
  },
};

/** Where a clip is saved, inside the short's folder. */
function fileOf(clip: FoundClip): string {
  return join('raw', `${clipKey(clip)}.mp4`);
}

/** Downloads a clip, unless it is already there, and returns where it is inside the short's folder. */
export async function downloadClip({ folder, fetch }: StageContext, tries: Tries, clip: FoundClip): Promise<string> {
  await tries.call(() => downloadVideo('Pixabay', clip.file.url, join(folder, fileOf(clip)), fetch));
  return fileOf(clip);
}

/** Returns the first clip that can't be had, if there is one. */
async function downloadAll(context: StageContext, tries: Tries, clips: FoundClip[]): Promise<FoundClip | null> {
  for (const clip of clips) {
    try {
      await downloadClip(context, tries, clip);
    } catch (error) {
      if (!(error instanceof ClipUnavailable)) throw error;
      context.log(`${clip.credit.url}: ${error.message}. Choosing again.`);
      return clip;
    }
  }
  return null;
}

/**
 * Drops clips that share fewer than half their words with the search, because Pixabay's results
 * are loose: a bridge at sunrise also brings up beaches and forests. The city's own words don't
 * count there, or any clip of the city would pass. Then clips that name the place or the city come
 * first, because a tall clip of the wrong city is no use. Then tall ones, then the closest match.
 */
export function rankClips<T extends { about: string; file: { width: number; height: number } }>(clips: T[], query: string, names: { place: string | null; city: string }): T[] {
  const cityWords = wordsOf(names.city);
  const allWords = wordsOf(query);
  const ownWords = allWords.filter((word) => !cityWords.includes(word));
  const queryWords = ownWords.length > 0 ? ownWords : allWords;
  // One shared word, such as "bridge", says too little.
  const needed = Math.max(Math.min(2, queryWords.length), Math.ceil(queryWords.length / 2));
  const matches = ({ about }: T) => {
    const words = new Set(wordsOf(about));
    return queryWords.filter((word) => words.has(word)).length;
  };
  const score = (clip: T) => {
    const { place, city } = names;
    const isTall = clip.file.height > clip.file.width;
    return Number(place !== null && namesIt(clip.about, place)) * 4 + Number(namesIt(clip.about, city)) * 2 + Number(isTall);
  };
  return clips
    .filter((clip) => matches(clip) >= needed)
    .sort((a, b) => score(b) - score(a) || matches(b) - matches(a));
}

/** The clips Claude wrote the shot for come before those the searches found. */
export function chosenFirst(chosen: FoundClip[], others: FoundClip[]): FoundClip[] {
  const keys = chosen.map(clipKey);
  return [...chosen, ...others.filter((clip) => !keys.includes(clipKey(clip)))].slice(0, footage.clipsPerShot);
}

/** Two from the first search, then one only the backup found, so three checks reach both. With Claude's own clips in front, these are the reserve. */
export function mixClips(first: FoundClip[], backup: FoundClip[]): FoundClip[] {
  const found = new Set(first.map(clipKey));
  const others = backup.filter((clip) => !found.has(clipKey(clip)));
  return [...first.slice(0, 2), ...others.slice(0, 1), ...first.slice(2), ...others.slice(1)].slice(0, footage.clipsPerShot);
}

/** The best clip for each shot, never the same one twice. */
export function chooseClips(optionsPerShot: FoundClip[][]): FoundClip[] {
  const choose = (index: number, taken: string[]): FoundClip[] | null => {
    if (index === optionsPerShot.length) return [];
    for (const clip of optionsPerShot[index]) {
      if (taken.includes(clipKey(clip))) continue;
      const rest = choose(index + 1, [...taken, clipKey(clip)]);
      if (rest) return [clip, ...rest];
    }
    return null;
  };
  const chosen = choose(0, []);
  if (chosen) return chosen;
  const empty = optionsPerShot.findIndex((options) => options.length === 0);
  throw new ShortsError(
    empty >= 0 ? `No footage fits shot ${empty + 1}. Try another topic.` : 'Not enough different clips for every shot. Try another topic.',
  );
}
