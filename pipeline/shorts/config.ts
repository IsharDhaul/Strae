// Every model name, price and limit the shorts builder uses. Prices are US dollars per million
// tokens, copied from each provider's pricing page on 2026-12-28. The spending cap uses them, so
// check them again whenever a model changes.

export const scriptModel = {
  name: 'claude-sonnet-5-6',
  inputPrice: 2,
  outputPrice: 10,
  effort: 'medium',
  /** Includes Claude's thinking, so it is much longer than the shot list itself. */
  maxOutputTokens: 9000,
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
  /** For shorts from before styles. */
  maxShots: 3,
  /** About what can be read in the shortest shot. */
  maxTextLength: 60,
  /** Pixabay refuses a longer search. */
  maxQueryLength: 100,
} as const;

/**
 * The styles of a quick clip (PRD section 11). `shots` is how many clips Claude writes for, and
 * `keep` the fewest that may be left after the footage check. `cityClips` is how many clips have to
 * name the city before Claude is paid. `seconds` is how much of each clip is checked and can be used.
 */
export const styles = {
  switch: { shots: { min: 7, max: 9 }, keep: 6, cityClips: 9, seconds: 4 },
  drop: { shots: { min: 6, max: 8 }, keep: 5, cityClips: 7, seconds: 4 },
  day: { shots: { min: 4, max: 6 }, keep: 3, cityClips: 5, seconds: 3.5 },
  reveal: { shots: { min: 3, max: 4 }, keep: 2, cityClips: 3, seconds: 5 },
  // How many things are ranked can be set. It takes one clip more than that, so that one can fail.
  ranking: { shots: { min: 3, max: 5 }, keep: 3, cityClips: 4, seconds: 5 },
  // Three pairs, of which one can be left out.
  pick: { shots: { min: 6, max: 6 }, keep: 4, cityClips: 7, seconds: 4 },
} as const;

export const styled = {
  /** Words on screen are read in a second or two. */
  maxWords: 6,
  /** The switch: "This is not X" over three pictures, "This is…" over three faster ones, and then the city. */
  switchOpening: [0.9, 0.75, 0.45, 0.4, 0.4, 0.4],
  switchShot: 0.83,
  switchMaxShots: 10,
  /** The drop: one slow picture, then fast ones, then one to end on. */
  dropOpening: 1.8,
  dropShot: 0.85,
  dropMaxShots: 10,
  dropEnding: 2,
  /** The ranking and the pick: how long the opening line and the closing line are there. */
  hookSeconds: 1.6,
  closingSeconds: 1.5,
  /** The ranking ends on a question, because people love to disagree. The pick is made to be sent on. */
  closing: { ranking: 'Wrong order?', pick: 'Now ask your group chat' },
  /** How long the small wordmark is on screen at the end. */
  wordmarkSeconds: 1,
} as const;

/** Places people would take a beautiful clip for. The switch says the video is not one of them. */
export const LOOKALIKES = ['Amsterdam', 'Bali', 'Barcelona', 'Dubai', 'Hawaii', 'Hong Kong', 'London', 'Los Angeles', 'Paris', 'Rio de Janeiro', 'Santorini', 'Singapore', 'Sydney', 'the Maldives', 'Tokyo', 'Venice'] as const;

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

/** Only for shorts from before styles: how long each shot lasts, by how many the script has, and the end card after them. Two shots left from three keep their length. */
export const shotSeconds: Record<number, number> = { 1: 7, 2: 4, 3: 3.5 };
export const endCardSeconds = 2;

/** How the music is listened to, so cuts can follow it. */
export const beats = {
  /** Only the start of a track is used. */
  listenSeconds: 90,
  rate: 11_025,
  stepSeconds: 0.01,
  /** Two hits closer than this are one. */
  apartSeconds: 0.12,
  /** How much a hit adds at all pitches together, compared with what is usual around it. Set by trying one real track. */
  minStrength: 5,
  usualSeconds: 0.4,
  /** How much louder the music is after its drop, in decibels, over this many seconds before and after. */
  minRise: 3,
  dropWindow: 1.5,
  /** How far a cut may move to meet a hit, and the least time a picture stays. */
  reach: 0.2,
  shortestShot: 0.3,
} as const;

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
  /** How much the brightest letter of the small wordmark differs from the clip under it, out of 255. */
  wordmarkChange: 60,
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
