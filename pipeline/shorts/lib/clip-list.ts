// Finds the clips there are before Claude writes, so it writes shots that footage exists for. Nothing
// here is paid for. A topic with too little footage stops the run, and says what there is instead.

import { clipList, footage, footageCheck, quickClip, styles } from '../config.ts';
import type { FoundClip } from '../sources/source.ts';
import { TopicDropped } from './errors.ts';
import { isElsewhere, namesHome, type Home } from './other-place.ts';
import { namesIt, namesPlace, wordsOf } from './places.ts';
import { clipKey } from './used-clips.ts';

/** Words of a topic that say how it is filmed, which few clips mention. */
const VAGUE = new Set(['above', 'below', 'view', 'views', 'video', 'clip']);
const SHOWN_TITLES = 8;
const SHOWN_SUBJECTS = 10;

/** What any clip must be, before anyone looks at it. */
export function canUse(clip: FoundClip, seconds: number, used: Set<string>): boolean {
  return (
    clip.seconds >= seconds + footage.spareSeconds &&
    clip.file.bytes <= footage.maxBytes &&
    !used.has(clipKey(clip)) &&
    // The footage check would send its frames to Google, which may train on them.
    !(footageCheck.plan === 'free' && clip.noAiTraining)
  );
}

/** Short searches find more of a city than long ones, because Pixabay matches loosely. */
export function listSearches(topic: string, { city, country }: Home): string[] {
  const all = [`${city} ${topic}`, city, ...(country ? [`${city} ${country}`] : [])];
  return [...new Set(all.map((query) => query.slice(0, quickClip.maxQueryLength).trim()))];
}

/** Whether a clip's text names the city, or one of its landmarks. */
export function isOfCity(home: Home, sights: string[]): (clip: FoundClip) => boolean {
  return ({ about }) => namesHome(about, home) || sights.some((name) => namesPlace(about, name));
}

/**
 * The clips Claude can write for: first those of the city that fit the topic, then others of the
 * city, then those that fit the topic and name no place. `sights` are the city's landmarks.
 */
export function listClips(found: FoundClip[], topic: string, home: Home, sights: string[], used: Set<string>): FoundClip[] {
  const shortest = Math.min(...Object.values(styles).map(({ seconds }) => seconds));
  const usable = [...new Map(found.map((clip) => [clipKey(clip), clip])).values()].filter(
    (clip) => canUse(clip, shortest, used) && !isElsewhere(clip.about, home),
  );
  const isOurs = isOfCity(home, sights);
  const fits = fitsTopic(topic, home.city);
  const ofCity = usable.filter(isOurs);
  const fitting = ofCity.filter(fits);
  if (fitting.length < clipList.minClips) throw new TopicDropped(tooFew(home.city, topic, ofCity, fitting.length));
  return [...fitting, ...ofCity.filter((clip) => !fits(clip)), ...usable.filter((clip) => !isOurs(clip) && fits(clip))].slice(0, clipList.maxClips);
}

/** "beaches" is "beach", "ferries" is "ferry" and "boats" is "boat". */
function singular(word: string): string {
  if (word.length <= 3 || word.endsWith('ss')) return word;
  if (word.endsWith('ies')) return `${word.slice(0, -3)}y`;
  return word.replace(/(?<=ch|sh|x|ss)es$|s$/, '');
}

/** At least half of the topic's words, where "boats" is also "boat". */
function fitsTopic(topic: string, city: string): (clip: FoundClip) => boolean {
  const wordsIn = (text: string) => [...new Set(wordsOf(text).map(singular))];
  const cityWords = wordsIn(city);
  const wanted = wordsIn(topic).filter((word) => !cityWords.includes(word) && !VAGUE.has(word));
  return ({ about }) => {
    const words = new Set(wordsIn(about));
    return wanted.filter((word) => words.has(word)).length >= Math.ceil(wanted.length / 2);
  };
}

function tooFew(city: string, topic: string, clips: FoundClip[], fitting: number): string {
  const start = `There is not enough footage of "${topic}" in ${city}, so this topic is dropped before Claude is paid. ${fitting} usable clips fit it, and it takes ${clipList.minClips}.`;
  if (clips.length === 0) return `${start} Pixabay has no usable clips that name ${city}.`;
  const counts = new Map<string, number>();
  // The title, then the tags, then a sentence.
  for (const { about } of clips) {
    const tags = (about.split('. ')[1] ?? '').split(',').map((tag) => tag.trim().toLowerCase().replaceAll('-', ' '));
    for (const tag of new Set(tags)) if (tag && !namesIt(tag, city.toLowerCase())) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  const subjects = [...counts].sort((a, b) => b[1] - a[1]).slice(0, SHOWN_SUBJECTS).map(([tag, count]) => `${tag} (${count})`);
  const titles = clips.slice(0, SHOWN_TITLES).map(({ about }) => `\n- ${about.split('. ')[0]}`);
  return `${start}\nPixabay has ${clips.length} usable clips that name ${city}, such as:${titles.join('')}\nTheir most common subjects: ${subjects.join(', ')}.`;
}

/** What Claude reads about a clip. Each one is on a single line, in quotes, so its text can't look like part of our request. */
export function clipLine({ about, seconds }: FoundClip, index: number): string {
  return `${index + 1} | ${Math.floor(seconds)} s | ${JSON.stringify(about.split(/\s+/).filter(Boolean).slice(0, clipList.maxWords).join(' '))}`;
}
