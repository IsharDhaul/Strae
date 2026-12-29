// Picks the few places Claude may name. The saved places come from "npm run places", and there are
// tens of thousands for one city, so only sights that fit the topic are sent.

import { readdirSync } from 'node:fs';
import { join } from 'node:path';

import { normalizeName, type Area, type Place } from '../../places/clean.ts';
import type { Kind } from '../../places/kinds.ts';
import { MAX_PLACES } from '../config.ts';
import { ShortsError } from './errors.ts';
import { fileExists, readJson } from './files.ts';

export type SavedPlaces = { area: Area; places: Place[] };
export type PlaceChoice = { id: string; name: string };

// Stock footage must never be shown as a specific restaurant, shop or hotel (PRD section 11).
const sightKinds: ReadonlySet<Kind> = new Set<Kind>(['sight', 'culture', 'worship', 'outdoors', 'fun']);
const smallWords = new Set(['a', 'an', 'and', 'at', 'by', 'for', 'from', 'in', 'near', 'of', 'on', 'over', 'the', 'to', 'with']);

/** The saved places for a city. `areaId` says which file, for when the area has another name than the city. */
export function readPlaces(folder: string, city: string, areaId: string | null): SavedPlaces {
  const howTo = 'Run "npm run places" first, and name the area with --area if it is not called the same as the city.';
  if (areaId !== null) {
    const file = join(folder, `${areaId}.json`);
    if (!/^[a-z0-9-]+$/.test(areaId) || !fileExists(file)) throw new ShortsError(`No saved places for that area. ${howTo}`);
    return readJson(file);
  }
  const files = fileExists(folder) ? readdirSync(folder).filter((file) => file.endsWith('.json')) : [];
  for (const file of files) {
    const saved = readJson<SavedPlaces>(join(folder, file));
    if (normalizeName(saved.area.name) === normalizeName(city)) return saved;
  }
  throw new ShortsError(`No saved places for that city. ${howTo}`);
}

/**
 * Sights with most of their name in the topic, then the area's landmarks. Overture does not say how
 * famous a place is, and a looser match brings in dozens of obscure ones. The prompt also asks
 * Claude to use only a place it knows is famous.
 */
export function choosePlaces({ area, places }: SavedPlaces, topic: string): PlaceChoice[] {
  const topicWords = new Set(wordsOf(topic));
  const landmarks = new Set(area.landmarks.map(normalizeName));
  const ranked = places
    .filter((place) => sightKinds.has(place.kind))
    .map((place) => {
      const words = wordsOf(place.name);
      const shared = words.filter((word) => topicWords.has(word)).length;
      return { place, shared, share: shared / Math.max(words.length, 1), isLandmark: landmarks.has(normalizeName(place.name)) };
    })
    .filter(({ share, isLandmark }) => share > 0.5 || isLandmark)
    .sort((a, b) => b.shared - a.shared || b.share - a.share || b.place.confidence - a.place.confidence);

  // One entry per name. Overture can list a sight twice, and the most trusted copy comes first.
  const byName = new Map<string, PlaceChoice>();
  for (const { place } of ranked) {
    const key = normalizeName(place.name);
    if (!byName.has(key)) byName.set(key, { id: place.overtureId, name: place.name });
  }
  return [...byName.values()].slice(0, MAX_PLACES);
}

function wordsOf(text: string): string[] {
  return [...new Set(normalizeName(text).split(' '))].filter((word) => !smallWords.has(word));
}
