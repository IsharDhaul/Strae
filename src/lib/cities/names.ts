// Finds cities and countries by name, on the phone and offline, for Search and the home step.
//
// Two things decide the order together: how well the name matches, and how many people live there. A
// whole name counts as much as a hundred times the people, so Rome beats a village called Rom, and
// Lima beats Limassol. Where that still picks the wrong city for a traveler, exceptions.json says so.

import exceptions from './exceptions.json' with { type: 'json' };
import { allCountries, cellKeys, cityAt, linesIn, type City } from './index.ts';
import metros from './metros.json' with { type: 'json' };

export type NameMatch =
  | { kind: 'country'; countryCode: string; country: string }
  /** Small towns are not well known. Sights go above them. */
  | { kind: 'city'; city: City; isWellKnown: boolean };

const FEWEST_LETTERS = 2;
const MOST_MATCHES = 8;
/** With a country added, someone is looking for one of many: "Lisbon US". */
const MOST_IN_COUNTRY = 20;
/** Under the main city: "at most two others with the same name" (PRD R7). */
const MOST_NAMESAKES = 2;

// Scores are powers of ten of the people in thousands, so 3 is a million.
const WHOLE_NAME = 2;
const LATER_WORD = -1;
const WELL_KNOWN = 2;
/** Of a country, while less than half its name is typed. Rome (3.5) stays above Romania for "Rom". */
const COUNTRY_START = 3.3;
const FIRST = 100;

const thousandsAround: Record<string, number | undefined> = metros;
const preferred = new Set(exceptions.preferred.map(({ id }) => id));
const countryNames = allCountries.map((country) => {
  const others: Record<string, string[] | undefined> = exceptions.countriesAlsoCalled;
  return { ...country, names: [country.country, ...(others[country.countryCode] ?? [])].map(plain) };
});

type Index = {
  /** Every plain name, each after a line break. One long text is much faster to look through than a list. */
  text: string;
  /** Where each name starts in the text. */
  starts: number[];
  names: string[];
  /** The city's own name, when this is another one for it. */
  ownNames: string[];
  ids: number[];
  countryCodes: string[];
  scores: number[];
  cells: number[];
  rows: number[];
};

const index: Index = { text: '', starts: [], names: [], ownNames: [], ids: [], countryCodes: [], scores: [], cells: [], rows: [] };
let cellsRead = 0;
let isReady = false;

/** Reads the list a little at a time, so the first letter typed doesn't wait for it. */
export function prepareNames(): void {
  if (isReady) return;
  readUntil(Date.now() + 6);
  if (!isReady) setTimeout(prepareNames, 10);
}

/** Best first. The words can end in a country: "Lisbon US" or "Lisbon, Portugal". */
export function findByName(words: string): NameMatch[] {
  const wanted = plain(words);
  if (wanted.length < FEWEST_LETTERS) return [];
  readUntil(Infinity);
  const inCountry = findInCountry(wanted);
  if (inCountry.length > 0) return inCountry;

  const countries = countryNames.flatMap(({ names, ...country }) => {
    const score = Math.max(...names.map((name) => scoreCountry(name, wanted)));
    return score > 0 ? [{ score, match: { kind: 'country' as const, ...country } }] : [];
  });
  const { mains, namesakes } = groupByName(findCities(wanted));
  // The best match goes on top even when it is a village, unless a country has the name. Then the
  // country is the main one, and every town called Peru is one of the others.
  const hasCountry = countries.some(({ score }) => score >= FIRST);
  if (hasCountry && mains.length > 0 && index.ownNames[mains[0].at] === wanted) namesakes.unshift(...mains.splice(0, 1));
  const known = mains.filter((main, place) => (place === 0 && !hasCountry) || Math.min(main.score, main.rank) >= WELL_KNOWN);
  const small = mains.filter((main) => !known.includes(main)).slice(0, MOST_MATCHES);
  const top = [...countries, ...known.map((found) => ({ score: found.rank, match: toMatch(found, true) }))];
  return [
    ...top.sort((a, b) => b.score - a.score).map(({ match }) => match),
    ...namesakes.slice(0, MOST_NAMESAKES).map((found) => toMatch(found, false)),
    ...small.map((found) => toMatch(found, false)),
  ].slice(0, MOST_MATCHES);
}

/** The well-known name these words were probably meant to be, or null. For "did you mean". */
export function closestName(words: string): string | null {
  const wanted = plain(words);
  if (wanted.length < 4) return null;
  readUntil(Infinity);
  const most = wanted.length < 7 ? 1 : 2;
  let best: { name: string; slips: number; score: number } | null = null;
  const consider = (name: string, score: number, spelled: () => string) => {
    if (Math.abs(name.length - wanted.length) > most) return;
    const slips = countSlips(name, wanted, most);
    if (slips > most || (best && (slips > best.slips || (slips === best.slips && score <= best.score)))) return;
    best = { name: spelled(), slips, score };
  };
  for (const { names, country } of countryNames) {
    for (const name of names) consider(name, FIRST, () => country);
  }
  index.names.forEach((name, at) => {
    if (index.scores[at] >= WELL_KNOWN) consider(name, index.scores[at], () => cityOf(at).name);
  });
  return (best as { name: string } | null)?.name ?? null;
}

// ---------- Matching ----------

type Found = { at: number; score: number; rank: number };

function findCities(wanted: string, countryCodes?: Set<string>): Found[] {
  // A city can match by its own name and by another one, and is listed once.
  const best = new Map<number, Found>();
  const look = (before: string, bonus: number) => {
    const text = before + wanted;
    for (let from = index.text.indexOf(text); from >= 0; from = index.text.indexOf(text, from + 1)) {
      const at = nameAt(from + (before === '\n' ? 1 : 0));
      if (countryCodes && !countryCodes.has(index.countryCodes[at])) continue;
      const score = index.scores[at];
      const isWhole = before === '\n' && index.names[at].length === wanted.length;
      const rank = score + (isWhole ? WHOLE_NAME : bonus);
      const other = best.get(index.ids[at]);
      if (!other || other.rank < rank) best.set(index.ids[at], { at, score, rank });
    }
  };
  look('\n', 0);
  // Two letters start a word in thousands of names, which would only slow the first answer down.
  if (wanted.length > 2) look(' ', LATER_WORD);
  return [...best.values()].sort((a, b) => b.rank - a.rank || a.at - b.at);
}

function findInCountry(wanted: string): NameMatch[] {
  const words = wanted.split(' ');
  // The longest country first: "San Jose Costa Rica" is in Costa Rica.
  for (let cut = 1; cut < words.length; cut++) {
    const last = words.slice(cut).join(' ');
    const codes = countryNames.filter(({ names }) => names.some((name) => name.startsWith(last)));
    if (codes.length === 0) continue;
    const whole = codes.filter(({ names }) => names.includes(last));
    const inside = new Set((whole.length > 0 ? whole : codes).map(({ countryCode }) => countryCode));
    const name = words.slice(0, cut).join(' ');
    // While the country is still being typed, a longer name wins: "San J" is not San in Japan.
    if (whole.length === 0 && findCities(wanted).length > 0) continue;
    const found = findCities(name, inside);
    if (found.length > 0) {
      return found.slice(0, MOST_IN_COUNTRY).map((one) => toMatch(one, one.score >= WELL_KNOWN));
    }
  }
  return [];
}

/** The best city of each name, and the others called the same as the very first one. */
function groupByName(found: Found[]): { mains: Found[]; namesakes: Found[] } {
  const groups = new Map<string, Found[]>();
  for (const one of found) {
    const name = index.ownNames[one.at];
    const group = groups.get(name);
    if (group) group.push(one);
    else groups.set(name, [one]);
  }
  const sorted = [...groups.values()].map((group) => {
    const choice = group.find(({ at }) => preferred.has(index.ids[at])) ?? group[0];
    // It takes the place its name earned.
    return [{ ...choice, rank: group[0].rank }, ...group.filter((one) => one !== choice)];
  });
  return { mains: sorted.map((group) => group[0]), namesakes: sorted[0]?.slice(1) ?? [] };
}

function scoreCountry(name: string, wanted: string): number {
  if (name === wanted) return FIRST * 2;
  if (wanted.length < 3 || !name.startsWith(wanted)) return 0;
  return wanted.length * 2 >= name.length ? FIRST : COUNTRY_START;
}

/** How many letters are wrong, missing, extra or swapped. Stops counting past `most`. */
function countSlips(a: string, b: string, most: number): number {
  let older: number[] = [];
  let last = Array.from({ length: b.length + 1 }, (_, at) => at);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const isSame = a[i - 1] === b[j - 1];
      row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (isSame ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], older[j - 2] + 1);
    }
    if (Math.min(...row) > most) return most + 1;
    older = last;
    last = row;
  }
  return last[b.length];
}

// ---------- The list ----------

const cityOf = (at: number): City => cityAt(cellKeys[index.cells[at]], index.rows[at]);
const toMatch = ({ at }: Found, isWellKnown: boolean): NameMatch => ({ kind: 'city', city: cityOf(at), isWellKnown });

function nameAt(position: number): number {
  let low = 0;
  let high = index.starts.length - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (index.starts[middle] <= position) low = middle;
    else high = middle - 1;
  }
  return low;
}

const otherNames = new Map(exceptions.alsoCalled.map(({ id, names }) => [id, names]));

function readUntil(deadline: number): void {
  if (isReady) return;
  while (cellsRead < cellKeys.length) {
    const cell = cellsRead++;
    linesIn(cellKeys[cell]).forEach((line, row) => {
      const [id, name, countryCode, , , radiusKm] = line.split('\t');
      const own = plain(name);
      // The list has no populations, but the radius was made from one: 0.01 km for each square root.
      const thousands = thousandsAround[id] ?? Number(radiusKm) ** 2 * 10;
      for (const called of [name, ...(otherNames.get(Number(id)) ?? [])]) {
        index.names.push(called === name ? own : plain(called));
        index.ownNames.push(own);
        index.ids.push(Number(id));
        index.countryCodes.push(countryCode);
        index.scores.push(Math.log10(Math.max(1, thousands)));
        index.cells.push(cell);
        index.rows.push(row);
      }
    });
    if (Date.now() > deadline) return;
  }
  let start = 1;
  for (const name of index.names) {
    index.starts.push(start);
    start += name.length + 1;
  }
  index.text = `\n${index.names.join('\n')}`;
  isReady = true;
}

/** Letters that don't come apart into a plain one and an accent. */
const PLAIN_LETTERS: Record<string, string | undefined> = {
  ß: 'ss', æ: 'ae', œ: 'oe', ø: 'o', đ: 'd', ð: 'd', þ: 'th', ł: 'l', ħ: 'h', ı: 'i', ə: 'e',
};

/** "São Tomé" and "sao tome" are the same name, and so are "Saint-Denis" and "saint denis". */
function plain(text: string): string {
  let words = text.toLowerCase();
  // Most names have no accents, and taking letters apart is the slow step.
  if (/[^ -~]/.test(words)) {
    words = words
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^ -~]/g, (letter) => PLAIN_LETTERS[letter] ?? (/[‘’ʻ]/.test(letter) ? '' : letter));
  }
  return /[^a-z0-9 ]|  /.test(words) ? words.replace(/['.`]/g, '').replace(/[-–,/()\s]+/g, ' ').trim() : words.trim();
}
