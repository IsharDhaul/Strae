// Picks the few places Claude may name. The saved places come from "npm run places", and there are
// tens of thousands for one city, so only sights that fit the topic are sent.

import { readdirSync } from 'node:fs';
import { join } from 'node:path';

import { normalizeName, type Area, type Place } from '../../places/clean.ts';
import type { Kind } from '../../places/kinds.ts';
import { MAX_PLACES } from '../config.ts';
import { ShortsError } from './errors.ts';
import { fileExists, readJson } from './files.ts';

export type SavedPlaces = { release: string; area: Area; places: Place[] };
export type PlaceChoice = { id: string; name: string };

// Stock footage must never be shown as a specific restaurant, shop or hotel (PRD section 11).
export const sightKinds: ReadonlySet<Kind> = new Set<Kind>(['sight', 'culture', 'worship', 'outdoors', 'fun']);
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
 * The saved places after "npm run sights", which are the ones the database gets. A short may only name
 * these. The area is still found in the unchecked files, so one that was never imported says so.
 */
export function readCheckedPlaces(folder: string, city: string, areaId: string | null): SavedPlaces {
  const saved = readPlaces(folder, city, areaId);
  const file = join(folder, 'checked', `${saved.area.id}.json`);
  if (!fileExists(file)) throw new ShortsError(`The places of ${saved.area.name} are not checked yet. Run "npm run sights".`);
  const checked = readJson<SavedPlaces>(file);
  if (checked.release !== saved.release) {
    throw new ShortsError(`The checked places of ${saved.area.name} are from an older "npm run places". Run "npm run sights".`);
  }
  return checked;
}

/**
 * Sights with most of their name in the topic, then the area's landmarks. Overture does not say how
 * famous a place is, and a looser match brings in dozens of obscure ones. The prompt also asks
 * Claude to use only a place it knows is famous. The city's own name says nothing about which sight
 * is meant, so it doesn't count.
 */
export function choosePlaces({ area, places }: SavedPlaces, topic: string, city: string): PlaceChoice[] {
  const cityWords = new Set(wordsOf(city));
  const topicWords = new Set(wordsOf(topic).filter((word) => !cityWords.has(word)));
  const landmarks = new Set(area.landmarks.map(normalizeName));
  const ranked = places
    .filter((place) => sightKinds.has(place.kind) && hasOurLetters(place.name))
    .map((place) => {
      const words = wordsOf(place.name).filter((word) => !cityWords.has(word));
      const shared = words.filter((word) => topicWords.has(word)).length;
      return { place, shared, share: shared / Math.max(words.length, 1), isLandmark: landmarks.has(normalizeName(place.name)) };
    })
    .filter(({ share, isLandmark }) => share > 0.5 || isLandmark)
    .sort((a, b) => b.shared - a.shared || b.share - a.share || b.place.confidence - a.place.confidence);

  // One entry per name. Overture can list a sight twice, and the most trusted copy comes first.
  const byName = new Map<string, (typeof ranked)[number]>();
  for (const entry of ranked) {
    const key = normalizeName(entry.place.name);
    if (!byName.has(key)) byName.set(key, entry);
  }
  // Landmarks are the best known, so a topic with many matches must not push them out.
  const chosen = [...byName.values()];
  let room = MAX_PLACES - chosen.filter(({ isLandmark }) => isLandmark).length;
  return chosen
    .filter(({ isLandmark }) => isLandmark || room-- > 0)
    .slice(0, MAX_PLACES)
    .map(({ place }) => ({ id: place.overtureId, name: place.name }));
}

/** The words that say what a text is about, each one once. */
export function wordsOf(text: string): string[] {
  return [...new Set(normalizeName(text).split(' '))].filter((word) => !smallWords.has(word));
}

/** Our font has only Latin letters and common signs. Anything else would be drawn in another typeface. */
export function hasOurLetters(text: string): boolean {
  return /^[\p{Script=Latin}\p{M}\p{N}\p{P}\p{Zs}+&$€£]*$/u.test(text);
}

/** The words of a text without accents, keeping their capitals. */
export function plainWords(text: string): string[] {
  return text.normalize('NFKD').replace(/\p{M}/gu, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

/** Accents don't matter: "Cancun" is "Cancún". A name of one word has to have its capital, because a city such as Nice is also an ordinary word. */
export function namesIt(text: string, name: string): boolean {
  if (normalizeName(name).includes(' ')) return ` ${normalizeName(text)} `.includes(` ${normalizeName(name)} `);
  return plainWords(text).includes(plainWords(name).join(''));
}

/** Our list has "The Grand Palace", and most people write "Grand Palace". */
export function namesPlace(text: string, name: string): boolean {
  // "The Skyline" without its "The" is an ordinary word, so it needs its capitals.
  if (/^the \S+$/i.test(name)) return ` ${plainWords(text).join(' ')} `.includes(` ${plainWords(name).join(' ')} `);
  return namesIt(text, name.replace(/^the /i, ''));
}

/** Names that show a clip is of the city. Only its landmarks, because other places can have names such as "Night Market". */
export function sightsOf(area: Area): string[] {
  return area.landmarks ?? [];
}
