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

/** How many of our places Claude can choose from. */
export const MAX_PLACES = 15;

/** The finished video (PRD section 11, Formats). */
export const video = { width: 1080, height: 1920 } as const;

/** How long each shot lasts, by how many shots there are, and the end card after them. */
export const shotSeconds: Record<number, number> = { 1: 7, 2: 4, 3: 3.5 };
export const endCardSeconds = 2;

export const footage = {
  /** The most Pixabay gives. It counts as one request, and its best matches are not always first. */
  resultsPerSearch: 200,
  /** Pixabay's own rule. */
  keepSearchHours: 24,
  /** A clip must run at least this much longer than its shot. */
  spareSeconds: 1,
  /** A clip is not used again for the same city within this time. */
  reuseAfterDays: 30,
  /** Kept for each shot, in order, so the footage check can move on to the next one. */
  clipsPerShot: 6,
  /** A few seconds of footage are not worth a bigger download. */
  maxBytes: 200_000_000,
} as const;
