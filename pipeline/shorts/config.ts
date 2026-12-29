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
