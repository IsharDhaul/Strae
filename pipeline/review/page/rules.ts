// Everything the page decides, without the page: what is still missing, what counts as watched, which words to
// show. The browser runs this file too, so it can only import types.

import type { QueueClip } from '../../../supabase/functions/_shared/review-clip.ts';

export const MAX_CAPTION = 150;
export const MAX_REASON = 200;

/** From one second to another, as the browser reports the parts of a video that really played. */
export type Part = [from: number, to: number];

/** What the reviewer has done with one clip so far. It outlives new links and going to another clip. */
export type Draft = {
  caption: string;
  showsNightlife: boolean | null;
  removed: string[];
  watched: Part[];
  /** Where the video was. */
  position: number;
};
/** A short comes with the caption Claude drafted, or an empty one. The reviewer changes or keeps it. */
export const newDraft = (clip?: Pick<QueueClip, 'source' | 'caption'>): Draft => ({ caption: clip && isShort(clip) ? clip.caption : '', showsNightlife: null, removed: [], watched: [], position: 0 });

export const isShort = ({ source }: Pick<QueueClip, 'source'>): boolean => source === 'strae-short';

// ---------- Watching ----------

/** Players leave tiny holes between parts, and stop just before the very end. */
const HOLE = 0.5;

/** Both lists as one, in order, with parts that touch joined. */
export function joinParts(one: Part[], other: Part[]): Part[] {
  const joined: Part[] = [];
  for (const [from, to] of [...one, ...other].sort((a, b) => a[0] - b[0])) {
    const last = joined.at(-1);
    if (last && from <= last[1]) last[1] = Math.max(last[1], to);
    else joined.push([from, to]);
  }
  return joined;
}

/** Whether every part of the video has played. A part that was skipped leaves a hole, so skipping never counts. */
export function isWatched(watched: Part[], seconds: number): boolean {
  if (!Number.isFinite(seconds) || seconds <= 0) return false;
  let reached = 0;
  for (const [from, to] of joinParts(watched, [])) {
    if (from > reached + HOLE) return false;
    reached = Math.max(reached, to);
  }
  return reached >= seconds - HOLE;
}

/** The first second that hasn't played, to go back to. */
export function firstHole(watched: Part[]): number {
  let reached = 0;
  for (const [from, to] of joinParts(watched, [])) {
    if (from > reached + HOLE) break;
    reached = Math.max(reached, to);
  }
  return reached;
}

// ---------- Approving ----------

/** Why nobody can approve this clip, whatever they fill in. Null when it can be. */
export function neverBecause(clip: QueueClip): string | null {
  if (clip.licenseVersion === null) return 'This clip has no active license, so it can’t be approved.';
  // The same rule as private.is_real_version in the database.
  if (!isShort(clip) && (clip.licenseVersion.trim() === '' || /^\s*sample/i.test(clip.licenseVersion))) {
    return 'This upload can’t be approved. Its uploader accepted sample terms, not the real upload terms.';
  }
  if (!clip.links) return 'This clip has no video, so it can’t be approved.';
  if (!clip.city || clip.seconds === null) return 'This clip’s city or length is missing, so it can’t be approved.';
  return null;
}

export const nightlifeLeft = (clip: QueueClip, { removed }: Draft): boolean =>
  clip.places.some(({ id, kind }) => kind === 'nightlife' && !removed.includes(id));

/** What still has to happen before Approve turns on. */
export function stillMissing(clip: QueueClip, draft: Draft, seconds: number): string[] {
  const never = neverBecause(clip);
  if (never) return [never];
  const missing: string[] = [];
  if (!isWatched(draft.watched, seconds)) missing.push('Play the video to its end. Parts you skip don’t count.');
  if (isShort(clip)) {
    const length = lengthOf(draft.caption);
    if (length === 0) missing.push('Write a caption.');
    if (length > MAX_CAPTION) missing.push(`Make the caption ${MAX_CAPTION} characters or shorter.`);
  }
  if (draft.showsNightlife === null) missing.push('Say if it shows nightlife.');
  if (draft.showsNightlife === false && nightlifeLeft(clip, draft)) missing.push(nightlifeWords(clip));
  return missing;
}

export function nightlifeWords(clip: QueueClip): string {
  const words = 'A nightlife place is on this clip, so nightlife has to be yes';
  return isShort(clip) ? `${words}, or take that place off.` : `${words}.`;
}

export function approval(clip: QueueClip, draft: Draft) {
  const answer = { action: 'approve', clipId: clip.id, showsNightlife: draft.showsNightlife };
  // An upload is its uploader's own, and review-clip refuses any change to it.
  return isShort(clip) ? { ...answer, caption: draft.caption.trim(), removePlaces: draft.removed } : answer;
}

/** As the database counts: an emoji is one, and spaces around the words are none. */
export const lengthOf = (text: string): number => [...text.trim()].length;

// ---------- Reasons ----------

export const reasonsFor = (source: QueueClip['source']): string[] =>
  source === 'strae-short'
    ? ['Wrong city', 'Looks AI-made', 'Shows a logo', 'The music or cuts feel off']
    : [
        'This doesn’t look like the place it names',
        'It has music we can’t use',
        'It has another app’s watermark',
        'It shows contact or payment details',
        'Someone is shown close up who may not have agreed',
        'It isn’t safe or allowed on Strae',
      ];

export function isReason(text: string): boolean {
  const length = lengthOf(text);
  return length > 0 && length <= MAX_REASON;
}

// ---------- Showing a clip ----------

/** The ones to check by eye first, otherwise as they are in the video. */
export const lookFirst = <T extends { checkByEye: boolean }>(footage: T[]): T[] => [
  ...footage.filter(({ checkByEye }) => checkByEye),
  ...footage.filter(({ checkByEye }) => !checkByEye),
];

/** Null for anything but a normal, secure web address, which is then shown as text only. */
export function safeLink(url: string): string | null {
  return url.startsWith('https://') && URL.canParse(url) ? url : null;
}

export function clock(seconds: number): string {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

export function wordsOf(short: NonNullable<QueueClip['short']>): string[] | string {
  if (short.words === null) return 'The words were not saved. Read them in the video.';
  return short.words.length > 0 ? short.words : 'This video shows no words.';
}

// ---------- The queue ----------

/** Adds a page of clips, each clip once. One that is there already gets its new links and stays in its place. */
export function addClips<T extends { id: string }>(known: T[], page: T[]): T[] {
  const news = new Map(page.map((clip) => [clip.id, clip]));
  const kept = known.map((clip) => news.get(clip.id) ?? clip);
  const ids = new Set(known.map(({ id }) => id));
  return [...kept, ...[...news.values()].filter(({ id }) => !ids.has(id))];
}

/** Links are renewed a little early, so one can't end while its video plays. */
const EARLY_MS = 3 * 60_000;
export const isOld = (loadedAt: number, secondsLeft: number, now: number): boolean => now >= loadedAt + secondsLeft * 1000 - EARLY_MS;

// ---------- What went wrong ----------

const problems: Record<string, string> = {
  // From review-clip and play-clip
  'not found': 'This clip is gone. Its uploader may have deleted it.',
  'not in review': 'Someone already decided this one.',
  'not live': 'This clip isn’t live anymore. Someone may have taken it down already.',
  'clip is not complete': 'This clip’s video, city or length is missing, so it can’t be approved.',
  'no real license': 'This clip has no real license, so it can’t be approved.',
  'say if it shows nightlife': 'Say if it shows nightlife first.',
  'caption needs 1 to 150 characters': 'The caption needs 1 to 150 characters.',
  'reason needs 1 to 200 characters': 'The reason needs 1 to 200 characters.',
  'an upload can not be changed': 'An upload’s caption and places can’t be changed.',
  'place is not on this clip': 'One of those places isn’t on this clip anymore. Load the page again.',
  'names a nightlife place': 'A nightlife place is on this clip, so nightlife has to be yes.',
  'bad request': 'Something was missing. Check what you filled in.',
  // From our own server
  'not a reviewer': 'This account can’t review clips. You were signed out here.',
  'signed out': 'Your sign-in ended. Sign in again.',
  'no account': 'No code was sent. Use the email you use in the app.',
  'wrong code': 'That code is wrong or too old.',
  'too many codes': 'Too many tries. Wait a minute and try again.',
  'no answer': 'The database can’t be reached.',
  'not from this page': 'The server refused this. Open the page at the address it printed.',
  'no server': 'The review server has stopped. Start it again with npm run review.',
};

/** After these, the clip in front of the reviewer is no longer theirs to decide. */
export const isGone = (error: string): boolean => ['not found', 'not in review', 'not live'].includes(error);
export const plainWords = (error: string): string => (Object.hasOwn(problems, error) ? problems[error] : 'Something went wrong. Try again.');
