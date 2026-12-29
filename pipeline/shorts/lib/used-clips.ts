// Remembers which clips our shorts used, so the same footage doesn't come back for a city too soon.
// It is one file for all shorts, in work/, so it never shows our cities in Git.

import { normalizeName } from '../../places/clean.ts';
import { footage } from '../config.ts';
import type { FoundClip } from '../sources/source.ts';
import { fileExists, readJson, saveJson } from './files.ts';

type UsedClip = { clip: string; city: string; shortId: string; usedAt: string };

export function clipKey({ source, credit }: Pick<FoundClip, 'source' | 'credit'>): string {
  return `${source}-${credit.id}`;
}

/** Clips other shorts used for this city lately. A short's own clips don't count against it when it resumes. */
export function recentlyUsed(file: string, { id, city }: { id: string; city: string }, now: Date): Set<string> {
  const oldest = now.getTime() - footage.reuseAfterDays * 86_400_000;
  return new Set(
    read(file)
      .filter((used) => used.shortId !== id && used.city === normalizeName(city) && new Date(used.usedAt).getTime() > oldest)
      .map(({ clip }) => clip),
  );
}

/**
 * Replaces what this short had before, in case it was finished again with other clips. A clip it
 * already had keeps its date, so running a finished short again doesn't block the clip for longer.
 */
export function markUsed(file: string, { id, city }: { id: string; city: string }, clips: string[], now: Date): void {
  const all = read(file);
  const others = all.filter(({ shortId }) => shortId !== id);
  const mine = clips.map((clip) => {
    const before = all.find((used) => used.shortId === id && used.clip === clip);
    return before ?? { clip, city: normalizeName(city), shortId: id, usedAt: now.toISOString() };
  });
  saveJson(file, [...others, ...mine]);
}

function read(file: string): UsedClip[] {
  return fileExists(file) ? readJson<UsedClip[]>(file) : [];
}
