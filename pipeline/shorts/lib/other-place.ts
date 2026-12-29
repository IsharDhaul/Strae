// Tells whether a clip's own text says it was filmed somewhere else, so no Gemini call is spent on it.
// It reads the app's lists of cities and countries. Clips that name no place at all are left to Gemini.

import exceptions from '../../../src/lib/cities/exceptions.json' with { type: 'json' };
import { allCities, allCountries, citiesWithin, findCity } from '../../../src/lib/cities/index.ts';
import metros from '../../../src/lib/cities/metros.json' with { type: 'json' };
import type { Area } from '../../places/clean.ts';
import { namesIt, plainWords } from './places.ts';

/** Our city and what belongs to it. `own` holds names in lowercase. */
export type Home = { city: string; countryCode: string | null; country: string | null; own: Set<string> };

/** Smaller cities are left out, because their names are too often ordinary words. */
const MIN_THOUSANDS = 100;
const NEAR_MILES = 30;

/** Cities that are far more often an ordinary word, even with a capital. */
const NEVER = new Set(['anchorage', 'band', 'batman', 'bo', 'boulder', 'colon', 'hue', 'independence', 'kitchener', 'la', 'male', 'man', 'mary', 'mesa', 'mobile', 'naga', 'oceanside', 'oral', 'pueblo', 'reading', 'riverside', 'rock island', 'ruse', 'sari', 'tamale', 'van']);
/** Cities that count only with a capital, and as a whole tag: "Nice, France", but not "Nice view". */
const WHOLE_TAG = new Set(['aurora', 'bath', 'buffalo', 'cairns', 'canton', 'columbia', 'como', 'cork', 'ella', 'flint', 'muscat', 'nancy', 'natal', 'nice', 'orange', 'perm', 'phoenix', 'providence', 'salta', 'savannah', 'split', 'victoria']);
/** Countries that count only with a capital. */
const CAPITAL = new Set(['america', 'chad', 'guinea', 'jersey', 'jordan', 'reunion', 'turkey']);
/** Longer names that hold one of the above, and say nothing about another country. */
const HARMLESS = ['New Jersey', 'New Mexico', 'North America', 'South America', 'Central America', 'Latin America', 'New South Wales', 'Jersey City', 'Guinea pig', 'Guinea pigs', 'Turkey tail', 'US dollar'];

/** Well-known parts of a country that are not on our lists. They count as ours anywhere in that country. */
const REGIONS: Record<string, string[]> = {
  US: ['Manhattan', 'Brooklyn', 'California', 'Florida', 'Texas', 'Hawaii', 'Alaska'],
  ES: ['Tenerife', 'Mallorca', 'Majorca', 'Ibiza'],
};

type Name = { words: string[]; countryCode: string | null; isCountry: boolean };

let byFirstWord: Map<string, Name[]> | null = null;

const otherNames = (cityId: number) => exceptions.alsoCalled.find(({ id }) => id === cityId)?.names ?? [];

/** Every name, found by its first word, with the longest first. */
function names(): Map<string, Name[]> {
  if (byFirstWord) return byFirstWord;
  const found = new Map<string, Name[]>();
  const add = (name: string, countryCode: string | null, isCountry: boolean) => {
    const words = plainWords(name);
    if (words.length === 0 || (!isCountry && NEVER.has(words.join(' ').toLowerCase()))) return;
    const first = words[0].toLowerCase();
    found.set(first, [...(found.get(first) ?? []), { words, countryCode, isCountry }]);
  };
  const countryNames: Record<string, string[] | undefined> = exceptions.countriesAlsoCalled;
  const thousands: Record<string, number | undefined> = metros;
  for (const { countryCode, country } of allCountries) for (const name of [country, ...(countryNames[countryCode] ?? [])]) add(name, countryCode, true);
  for (const { id, name, countryCode } of allCities()) {
    if ((thousands[id] ?? 0) >= MIN_THOUSANDS) for (const one of [name, ...otherNames(id)]) add(one, countryCode, false);
  }
  for (const [countryCode, regions] of Object.entries(REGIONS)) for (const name of regions) add(name, countryCode, true);
  // Our list only has it as New York City, and York is in it.
  add('New York', 'US', false);
  for (const name of HARMLESS) add(name, null, false);
  for (const list of found.values()) list.sort((a, b) => b.words.length - a.words.length);
  return (byFirstWord = found);
}

export function homeOf({ west, south, east, north }: Area, city: string): Home {
  const middle = { latitude: (south + north) / 2, longitude: (west + east) / 2 };
  const found = findCity(middle.latitude, middle.longitude);
  const near = found ? citiesWithin(NEAR_MILES, middle).flatMap(({ id, name }) => [name, ...otherNames(id)]) : [];
  const own = new Set([city, ...near].map((name) => plainWords(name).join(' ').toLowerCase()));
  // The state, not the country.
  if (found?.countryCode === 'US') own.add('georgia');
  return { city, countryCode: found?.countryCode ?? null, country: found?.country ?? null, own };
}

/** The other countries and well-known cities a text names. */
export function otherPlacesIn(about: string, { countryCode, own }: Home): string[] {
  const others = new Set<string>();
  for (const part of about.split(/[.,;:()\n]+/)) {
    const words = plainWords(part);
    for (let at = 0; at < words.length; at += 1) {
      const name = names().get(words[at].toLowerCase())?.find((one) => fits(one, words, at));
      if (!name) continue;
      const isOurs = own.has(name.words.join(' ').toLowerCase()) || (name.isCountry && name.countryCode === countryCode);
      if (!isOurs && name.countryCode !== null) others.add(name.words.join(' '));
      // So that "York" isn't found inside "New York".
      at += name.words.length - 1;
    }
  }
  return [...others];
}

function fits({ words: name, isCountry }: Name, words: string[], at: number): boolean {
  const here = words.slice(at, at + name.length);
  if (here.join(' ').toLowerCase() !== name.join(' ').toLowerCase()) return false;
  const key = name.join(' ').toLowerCase();
  const hasCapital = /^\p{Lu}/u.test(here[0]);
  // "US" and "UK", but not "us".
  if (key.length <= 2) return here[0] === name[0];
  if (isCountry) return hasCapital || !CAPITAL.has(key);
  return !WHOLE_TAG.has(key) || (hasCapital && words.length === name.length);
}

/** A clip that names our city stays, whatever else it names. */
export function isElsewhere(about: string, home: Home): boolean {
  return !namesIt(about, home.city) && otherPlacesIn(about, home).length > 0;
}
