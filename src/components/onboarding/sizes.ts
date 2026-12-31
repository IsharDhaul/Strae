// Sizes the mock draws on 1.1 to 1.26 that src/constants does not list. Measured from the PDF.

import { size, space } from '@/constants/layout';

/** Text sits a little further in than the buttons. */
export const textInset = space.s4;

export const welcome = { wordmark: 64, wordmarkTop: 58, wordmarkInset: space.s8, wordmarkDelay: 0.4, wordmarkFade: 0.6 } as const;

/** Seconds before the ways in open again, so the step someone left has faded out first. */
export const waysInDelay = 0.4;

/** Where the title starts, as a share of the screen. */
export const horizon = { title: 0.22, stopTitle: 0.35 } as const;

/** The mock's screen. The globe's places below are measured on it. */
export const drawnOn = { width: 393, height: 852 } as const;

/**
 * Where the one globe sits on each kind of step, and where the words under it start. It is `full`
 * on Welcome, a `horizon` over anything typed, `small` over questions and `high` over an answer.
 */
export const globeAt = {
  full: { radius: 262, middle: 556, words: 0 },
  horizon: { radius: 560, middle: -436, words: 0 },
  small: { radius: 132, middle: 196, words: 346 },
  high: { radius: 178, middle: 298, words: 508 },
  end: { radius: 212, middle: 329, words: 566 },
} as const;

/** Degrees a second. From the mock, where the pace someone picks also changes it. */
export const spins = { welcome: 1.6, still: 0, slow: 1.2, relaxed: 0.6, balanced: 1.6, packed: 3.4 } as const;

export const count = { fontSize: 44, lineHeight: 48, inset: space.s16 } as const;

export const answer = { height: 54, title: 118 } as const;

export const chip = { height: 34, icon: 14 } as const;

export const tick = { size: 24, border: 1.5 } as const;

export const progress = { height: 3, gap: 14, end: size.navButton + space.s12 } as const;

export const field = { value: { fontSize: 22, lineHeight: 27 }, height: size.touch, paddingBottom: space.s8 } as const;

export const code = { length: 6, gap: 10, line: 2, height: 56 } as const;

/** The first column on 1.7. */
export const factLabel = 106;

/** Between Continue and the keyboard. */
export const aboveKeyboard = space.s16;

/** Supabase sends one code a minute to the same address. */
export const RESEND_SECONDS = 60;
