// Which music a short gets. A mood comes from the person or from Claude, and the track from our list.
// A mood without music stops the run before the first paid call. A file that can't be played is only
// found when the video is made.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { z } from 'zod';

import { ShortsError } from './errors.ts';
import { fileExists, readJson, saveJson } from './files.ts';

export const MOODS = ['calm', 'dreamy', 'upbeat', 'epic'] as const;
export type Mood = (typeof MOODS)[number];

const Track = z.object({
  file: z.string(),
  title: z.string().min(1),
  artist: z.string().min(1),
  url: z.url(),
  license: z.url(),
  mood: z.enum(MOODS),
  /** YouTube, Instagram and others may claim a video with this music. Our own app has no such check. */
  inContentId: z.boolean(),
  /** Whether its page says it was made with AI. */
  isAiMade: z.boolean(),
});
export type Track = z.infer<typeof Track>;

const SHORTS = join(import.meta.dirname, '..');
export const MUSIC_FOLDER = join(SHORTS, 'music');

export function readTracks(): Track[] {
  return z.array(Track).min(1).parse(JSON.parse(readFileSync(join(SHORTS, 'music.json'), 'utf8')));
}

/** What suits each kind of scene. A topic with none of these words can have any mood. */
const SCENES: { words: RegExp[]; moods: Mood[] }[] = [
  { words: [/\b(temples?|shrines?|sunrises?|dawn)\b/i], moods: ['calm'] },
  { words: [/\bskylines?\b/i, /\b(nights?|night-?time|dark|dusk|evenings?)\b/i], moods: ['dreamy', 'calm'] },
  { words: [/\b(sunsets?|golden hour)\b/i], moods: ['dreamy'] },
  { words: [/\b(markets?|food|street (life|vendors?|performers?|music))\b/i], moods: ['upbeat'] },
  { words: [/\b(mountains?|drones?)\b/i], moods: ['epic'] },
];
const SEASIDE = /\b(beach\w*|islands?)\b/i;
const SEASIDE_MOODS: Mood[] = ['upbeat', 'epic'];

/** The moods that suit a topic. A beach or an island is never calm or dreamy, whatever else is in it. */
export function moodsFor(topic: string): Mood[] {
  if (SEASIDE.test(topic)) return SEASIDE_MOODS;
  const fitting = SCENES.filter(({ words }) => words.every((word) => word.test(topic))).flatMap(({ moods }) => moods);
  return fitting.length > 0 ? MOODS.filter((mood) => fitting.includes(mood)) : [...MOODS];
}

/** Claude can add a beach that the topic didn't mention. */
export function moodProblems(mood: Mood, texts: string[]): string[] {
  if (SEASIDE_MOODS.includes(mood) || !texts.some((text) => SEASIDE.test(text))) return [];
  return [`The mood is ${mood}, and a beach or an island is never calm or dreamy. Choose another mood you were offered, or write shots without one`];
}

/**
 * The moods Claude can choose from: the one the person set, or those that suit the topic. Only
 * moods we can play count, so a file that is missing on this computer stops the run here.
 */
export function moodsToOffer({ topic, mood }: { topic: string; mood?: Mood | null }, musicFolder: string): Mood[] {
  const wanted = mood ? [mood] : moodsFor(topic);
  const tracks = readTracks();
  const offered = wanted.filter((one) => tracks.some((track) => track.mood === one && isHere(track, musicFolder)));
  if (offered.length > 0) return offered;
  throw new ShortsError(noMusic(wanted, tracks));
}

function noMusic(wanted: Mood[], tracks: Track[]): string {
  const missing = tracks.filter((track) => wanted.includes(track.mood)).map(({ file, url }) => `\n- ${file} from ${url}`);
  const fix = missing.length > 0 ? `Download one of these into shorts/music/:${missing.join('')}\nOr` : 'Add a track to shorts/music.json, or';
  return `No music for this short. It needs a track that is ${wanted.join(' or ')}. ${fix} start again with another --mood. "Music" in pipeline/README.md says how.`;
}

function isHere({ file }: Track, musicFolder: string): boolean {
  return fileExists(join(musicFolder, file));
}

type UsedTrack = { shortId: string; file: string };

/**
 * A short keeps the track it got the first time. Otherwise it gets one with its mood, and not the
 * one the last short got, unless there is no other. `mood` is null for shorts from before moods.
 */
export function trackFor(shortId: string, mood: Mood | null, { workFolder, musicFolder }: { workFolder: string; musicFolder: string }, tracks = readTracks()): Track {
  const inMood = tracks.filter((track) => track.mood === (mood ?? OLD_MOOD));
  const file = join(workFolder, 'used-tracks.json');
  const used = fileExists(file) ? readJson<UsedTrack[]>(file) : [];
  const own = used.find((one) => one.shortId === shortId);
  const kept = mood === null ? chooseTrack(tracks.filter((track) => OLD_TRACKS.includes(track.file)), shortId) : inMood.find((track) => track.file === own?.file);
  if (kept) {
    if (!isHere(kept, musicFolder)) throw new ShortsError(`The music file ${kept.file} is missing from shorts/music/. Download it from ${kept.url}.`);
    // An older short is written down now, so the next one gets another track.
    if (!own) saveJson(file, [...used, { shortId, file: kept.file }]);
    return kept;
  }

  const here = inMood.filter((track) => isHere(track, musicFolder));
  if (here.length === 0) throw new ShortsError(noMusic([mood ?? OLD_MOOD], inMood));
  const others = here.filter((track) => track.file !== used.filter((one) => one.shortId !== shortId).at(-1)?.file);
  const track = chooseTrack(others.length > 0 ? others : here, shortId);
  saveJson(file, [...used.filter((one) => one.shortId !== shortId), { shortId, file: track.file }]);
  return track;
}

/** All our music was calm before tracks had a mood. */
export const OLD_MOOD: Mood = 'calm';
/** The whole list back then. Older shorts got one by their ID, so adding tracks must not change this. */
const OLD_TRACKS = ['andriig-calm-calm-music-632887.mp3', 'apalonbeats-calm-background-music-633774.mp3', 'monume-soft-background-music-577017.mp3'];

/** Always the same one for the same short. */
export function chooseTrack(tracks: Track[], id: string): Track {
  const sum = [...id].reduce((total, letter) => (total * 31 + letter.charCodeAt(0)) % 1_000_003, 0);
  return tracks[sum % tracks.length];
}
