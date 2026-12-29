// Stage 5 in PRD section 11: finds stock clips for each shot and downloads the best one. The rest
// stay on a list, so the footage check can move on when a clip turns out wrong.

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import { normalizeName } from '../../places/clean.ts';
import { footage, shotSeconds } from '../config.ts';
import { downloadVideo } from '../lib/download.ts';
import { ShortsError } from '../lib/errors.ts';
import { readJson } from '../lib/files.ts';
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
    const { shotList, places } = readJson<ScriptResult>(join(folder, 'script.json'));
    const tries = new Tries(log, context.retryWaitMs);
    const search = { env: context.env, fetch, now, cacheFolder: join(workFolder, 'searches') };
    const find = (query: string) => tries.call(() => searchPixabay(query, search));

    const seconds = shotSeconds[shotList.segments.length];
    const used = recentlyUsed(join(workFolder, 'used-clips.json'), request, now);
    const canUse = (clip: FoundClip) => clip.seconds >= seconds + footage.spareSeconds && !used.has(clipKey(clip));

    const optionsPerShot: FoundClip[][] = [];
    for (const { query, backupQuery, placeId } of shotList.segments) {
      const names = { place: places.find(({ id }) => id === placeId)?.name ?? null, city: request.city };
      const first = rankClips((await find(query)).filter(canUse), query, names);
      const backup = rankClips((await find(backupQuery)).filter(canUse), backupQuery, names);
      optionsPerShot.push(mixClips(first, backup));
    }

    const chosen = chooseClips(optionsPerShot);
    mkdirSync(join(folder, 'raw'), { recursive: true });
    const shots: ShotFootage[] = [];
    for (const [index, clip] of chosen.entries()) {
      log(`Shot ${index + 1}: ${clip.credit.url} (${optionsPerShot[index].length} to choose from)`);
      const file = await downloadClip(context, tries, clip);
      shots.push({ seconds, clip, file, options: optionsPerShot[index] });
    }
    return { shots };
  },
};

/** Returns where the file is, inside the short's folder. */
export async function downloadClip({ folder, fetch }: StageContext, tries: Tries, clip: FoundClip): Promise<string> {
  const file = join('raw', `${clipKey(clip)}.mp4`);
  await tries.call(() => downloadVideo('Pixabay', clip.file.url, join(folder, file), fetch));
  return file;
}

/**
 * Drops clips that share fewer than half their words with the search, because Pixabay's results
 * are loose: a bridge at sunrise also brings up beaches and forests. Then clips that name the
 * place or the city come first, because a tall clip of the wrong city is no use. Then tall ones.
 */
export function rankClips(clips: FoundClip[], query: string, names: { place: string | null; city: string }): FoundClip[] {
  const queryWords = new Set(normalizeName(query).split(' '));
  const score = (clip: FoundClip) => {
    const about = ` ${normalizeName(clip.about)} `;
    const has = (name: string | null) => name !== null && about.includes(` ${normalizeName(name)} `);
    return Number(has(names.place)) * 4 + Number(has(names.city)) * 2 + Number(clip.file.height > clip.file.width);
  };
  return clips
    .filter(({ about }) => {
      const words = new Set(normalizeName(about).split(' '));
      return [...queryWords].filter((word) => words.has(word)).length * 2 >= queryWords.size;
    })
    .sort((a, b) => score(b) - score(a));
}

/** Two from the first search, then one from the backup, so three checks always reach both. */
export function mixClips(first: FoundClip[], backup: FoundClip[]): FoundClip[] {
  const mixed = [...first.slice(0, 2), ...backup.slice(0, 1), ...first.slice(2), ...backup.slice(1)];
  return [...new Map(mixed.map((clip) => [clipKey(clip), clip])).values()].slice(0, footage.clipsPerShot);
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
