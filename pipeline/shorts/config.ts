// Every model name, price and limit the shorts builder uses. Prices are US dollars per million
// tokens, copied from each provider's pricing page on 2026-12-28. The spending cap uses them, so
// check them again whenever a model changes.

export const scriptModel = {
  name: 'claude-sonnet-5-6',
  inputPrice: 2,
  outputPrice: 10,
  effort: 'medium',
  /** Includes Claude's thinking, so it is much longer than the shot list itself. */
  maxOutputTokens: 6000,
} as const;

export const footageCheck = {
  name: 'gemini-3.5-flash-lite',
  /**
   * Whether our Gemini key is on Google's free plan. Change it to 'paid' if billing is turned on, or
   * the spending cap misses what the calls cost. On the free plan Google may train on what we send,
   * so clips whose author said no to AI training are left out.
   */
  plan: 'free' as 'free' | 'paid',
  inputPrice: 0.3,
  outputPrice: 2.5,
  thinking: 'medium',
  /** Three frames are about 3,400, and their twelve close-ups about 13,400. */
  maxInputTokens: 20_000,
  maxOutputTokens: 4000,
  /**
   * Our own limits, below Google's. Its free plan allowed 500 calls a day for this model on 28 December 2026.
   * Google shows the real ones only at https://aistudio.google.com/rate-limit.
   */
  callsPerMinute: 6,
  callsPerDay: 400,
  /** How many clips are looked at for one shot before giving up. */
  clipsPerShot: 3,
  frameWidth: 720,
} as const;

/** The first try and at most two retries (PRD section 11, Rules). */
export const MAX_TRIES = 3;
/** Doubles after each failed try. */
export const RETRY_WAIT_MS = 2000;

export const quickClip = {
  maxShots: 3,
  /** About what can be read in the shortest shot. */
  maxTextLength: 60,
  /** Pixabay refuses a longer search. */
  maxQueryLength: 100,
} as const;

/** The clips Claude is shown before it writes. */
export const clipList = {
  maxClips: 25,
  maxWords: 60,
  /** Fewer clips than this that name the city and fit the topic, and the run stops before Claude is paid. */
  minClips: 3,
  /** How many clips Claude can name for one shot. */
  perShot: 3,
} as const;

/** How many of our places Claude can choose from. */
export const MAX_PLACES = 15;

/** The finished video (PRD section 11, Formats). */
export const video = { width: 1080, height: 1920, fps: 30, minSeconds: 8, maxSeconds: 15 } as const;

/** How long each shot lasts, by how many the script has, and the end card after them. Two shots left from three keep their length. */
export const shotSeconds: Record<number, number> = { 1: 7, 2: 4, 3: 3.5 };
export const endCardSeconds = 2;

export const music = {
  /** About what video apps play at, in LUFS. */
  loudness: -14,
  /** The loudest moment, in decibels. Below 0, so phones don't crackle. */
  peak: -1.5,
  /** How far loud and quiet parts may be apart. */
  range: 11,
  fadeInSeconds: 0.5,
  fadeOutSeconds: 1.5,
} as const;

export const finalCheck = {
  maxBytes: 100_000_000,
  /** How far from the right loudness is still fine, in LUFS. */
  loudnessSpread: 1,
  /** A picture that stands still this long is frozen. */
  frozenSeconds: 1,
  /** How far apart the dark and light parts of a frame must be, out of 255. A blank one has 0. */
  minSpread: 4,
  /** A dot this close to black counts as black, from 0 to 1. Dark night clips under our shade are above it. */
  blackLevel: 0.04,
  /** How much darker a frame may be, on average, than our shade makes it. Out of 255. */
  maxDarker: 2,
  /** Rows at the top where the template never draws. */
  wordlessTop: 300,
  /** In decibels. A good render has about 47, and another picture about 10. */
  minLikeness: 30,
} as const;

export const footage = {
  /** The most Pixabay gives. It counts as one request, and its best matches are not always first. */
  resultsPerSearch: 200,
  /** Pixabay's own rule. */
  keepSearchHours: 24,
  /** Where in a clip we start. */
  startSeconds: 0.5,
  /** A clip must run at least this much longer than its shot. */
  spareSeconds: 1,
  /** A clip is not used again for the same city within this time. */
  reuseAfterDays: 30,
  /** Kept for each shot, in order, so the footage check can move on to the next one. */
  clipsPerShot: 6,
  /** A few seconds of footage are not worth a bigger download. */
  maxBytes: 200_000_000,
} as const;
