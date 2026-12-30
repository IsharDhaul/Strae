// The styles of a quick clip: which one a short gets, and what its pictures and words do over time.
// Our code decides the timing and Claude the clips and words, so every short of a style feels alike.

import { join } from 'node:path';

import { LOOKALIKES, styled, styles } from '../config.ts';
import { TopicDropped } from './errors.ts';
import { fileExists, readJson, saveJson } from './files.ts';

/** In the order they are tried when none has been used yet. */
export const STYLES = ['switch', 'drop', 'ranking', 'day', 'pick', 'reveal'] as const;
export type Style = (typeof STYLES)[number];

/** One picture in the video. `shot` counts the clips that passed, from 0. `from` is in seconds of the part that was checked. */
export type Picture = { shot: number; seconds: number; from: number; /** The clip goes on from the picture before, and only the words change. */ isContinued?: boolean };
/** `drop` is the picture that comes with the music's drop. */
export type Timeline = { pictures: Picture[]; drop: number | null };

/** What a short needs so that its words can be worked out again by the final check. */
export type Wording = { style: Style; /** Only the switch has one. */ notCity: string | null; city: string; /** The opening line of the ranking and the pick. */ hook?: string | null };

/** Which clip is on screen when. The fast styles show each clip twice, with other clips in between. */
export function timelineOf(style: Style, shots: number): Timeline {
  if (style === 'switch') {
    const opening = styled.switchOpening;
    const rest = Math.min(2 * shots - opening.length, styled.switchMaxShots);
    const lengths = [...opening, ...Array<number>(rest).fill(styled.switchShot)];
    return { pictures: lengths.map((seconds, i) => pictureOf(style, i % shots, seconds, i >= shots)), drop: opening.length };
  }
  if (style === 'drop') {
    // The first and the last clip are kept for the opening and the ending.
    const between = shots - 2;
    const fast = Math.min(2 * between, styled.dropMaxShots);
    return {
      pictures: [
        pictureOf(style, 0, styled.dropOpening, false),
        ...Array.from({ length: fast }, (_, i) => pictureOf(style, 1 + (i % between), styled.dropShot, i >= between)),
        pictureOf(style, shots - 1, styled.dropEnding, false),
      ],
      drop: 1,
    };
  }
  if (style === 'ranking' || style === 'pick') {
    const lengths = LISTS[style][shots];
    const { hookSeconds, closingSeconds } = styled;
    return {
      pictures: [
        { shot: 0, seconds: hookSeconds, from: 0 },
        ...lengths.map((seconds, i) => (i === 0 ? { shot: 0, seconds, from: hookSeconds, isContinued: true } : { shot: i, seconds, from: 0 })),
        { shot: shots - 1, seconds: closingSeconds, from: lengths.at(-1)!, isContinued: true },
      ],
      // Number one comes with the drop.
      drop: style === 'ranking' ? shots : null,
    };
  }
  const lengths = SLOW[style][shots];
  return { pictures: lengths.map((seconds, i) => pictureOf(style, i, seconds, false)), drop: null };
}

/** By how many clips passed. */
const SLOW: Record<'day' | 'reveal', Record<number, number[]>> = {
  day: { 3: [2.8, 2.8, 3], 4: [2.5, 2.5, 2.5, 2.8], 5: [2.2, 2.2, 2.2, 2.2, 2.6], 6: [2, 2, 2, 2, 2, 2.5] },
  reveal: { 2: [3.8, 4.6], 3: [2.6, 3.2, 4.4], 4: [2.2, 2.6, 3, 4] },
};

/** By how many clips passed. The opening and the closing line come on top. */
const LISTS: Record<'ranking' | 'pick', Record<number, number[]>> = {
  ranking: { 3: [2.4, 2.4, 3.2], 4: [2.3, 2.3, 2.3, 3], 5: [2.1, 2.1, 2.1, 2.1, 2.8] },
  pick: { 4: [1.9, 1.9, 1.9, 1.9], 6: [1.6, 1.6, 1.6, 1.6, 1.6, 1.6] },
};

/** The second time, a clip shows its end, so that it is another moment. */
function pictureOf(style: Style, shot: number, seconds: number, isSecond: boolean): Picture {
  return { shot, seconds, from: isSecond ? styles[style].seconds - seconds : 0 };
}

/** The words over each picture. `lines` has what each clip that passed says in the script. */
export function wordsOver({ pictures }: Timeline, { style, notCity, city, hook = null }: Wording, lines: (string | null)[]): (string | null)[] {
  if (style === 'switch') return pictures.map((_, i) => (i < 3 ? `This is not ${notCity}` : i < styled.switchOpening.length ? 'This is…' : city));
  if (style === 'ranking' || style === 'pick') {
    // The numbers count what is left, so a ranking stays whole when the footage check left one out.
    const listed = lines.map((line, i) => (style === 'ranking' ? `${lines.length - i}. ${line}` : line));
    return [hook, ...listed, styled.closing[style]];
  }
  // In the drop, a clip in the middle has no words, and the ones at the ends are only shown once.
  return pictures.map(({ shot }) => lines[shot]);
}

/** Places Claude can say it is not. Never one that shares a word with the short's own city. */
export function lookalikesFor(city: string): string[] {
  const own = city.toLowerCase().split(/\W+/);
  return LOOKALIKES.filter((name) => !name.toLowerCase().split(/\W+/).some((word) => own.includes(word)));
}

/** How many things a ranking has: what a person set, or as many as the city has clips for with one to spare. */
export function rankingSize(count: number | null | undefined, cityClips: number, city: string): number {
  const { min, max } = styles.ranking.shots;
  if (!count) return Math.max(min, Math.min(max, cityClips - 1));
  if (cityClips <= count) {
    throw new TopicDropped(`There is not enough footage of ${city} to rank ${count}, so this topic is dropped before Claude is paid. ${cityClips} usable clips name ${city} and are long enough, and it takes ${count + 1}.${cityClips > min ? ` Try --count ${cityClips - 1}.` : ''}`);
  }
  return count;
}

type UsedStyle = { shortId: string; style: Style };

/**
 * The style a person set, or the one that was used longest ago among those the city has clips for.
 * `cityClips` counts the clips that name the city and are at least this long.
 */
export function chooseStyle({ id, city, style }: { id: string; city: string; style?: Style | null }, cityClips: (seconds: number) => number, workFolder: string): Style {
  const isEnough = (one: Style) => cityClips(styles[one].seconds) >= styles[one].cityClips;
  if (style) {
    if (!isEnough(style)) {
      throw new TopicDropped(`There is not enough footage of ${city} for the style ${style}, so this topic is dropped before Claude is paid. ${cityClips(styles[style].seconds)} usable clips name ${city} and are long enough, and it takes ${styles[style].cityClips}. Styles that would fit: ${STYLES.filter(isEnough).join(', ') || 'none'}.`);
    }
    return style;
  }
  const fitting = STYLES.filter(isEnough);
  if (fitting.length === 0) throw new TopicDropped(`There is not enough footage of ${city} for any style, so this topic is dropped before Claude is paid. The clips that name ${city} are too few or too short.`);
  const used = readUsed(workFolder).filter(({ shortId }) => shortId !== id);
  const lastUse = (one: Style) => used.findLastIndex((past) => past.style === one);
  return fitting.reduce((best, one) => (lastUse(one) < lastUse(best) ? one : best));
}

/** Called once the script is done, so a short that failed doesn't count. */
export function markStyle({ id }: { id: string }, style: Style, workFolder: string): void {
  saveJson(fileIn(workFolder), [...readUsed(workFolder).filter(({ shortId }) => shortId !== id), { shortId: id, style }]);
}

const fileIn = (workFolder: string) => join(workFolder, 'used-styles.json');
const readUsed = (workFolder: string) => (fileExists(fileIn(workFolder)) ? readJson<UsedStyle[]>(fileIn(workFolder)) : []);
