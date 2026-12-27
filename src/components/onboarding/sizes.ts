// Sizes the mock draws on 1.1 to 1.8 that src/constants does not list. Measured from the PDF.

import { size, space } from '@/constants/layout';

/** Text sits a little further in than the buttons. */
export const textInset = space.s4;

export const welcome = { wordmark: 64, wordmarkTop: 58, wordmarkInset: space.s8, wordmarkDelay: 0.4, wordmarkFade: 0.6 } as const;

/** How far down the globe's lower edge reaches once it lifts, and where the title starts. */
export const horizon = { height: 0.16, title: 0.22, stopTitle: 0.35 } as const;

export const progress = { height: 3, gap: 14, end: size.navButton + space.s12 } as const;

export const field = { value: { fontSize: 22, lineHeight: 27 }, height: size.touch, paddingBottom: space.s8 } as const;

export const code = { length: 6, gap: 10, line: 2, height: 56 } as const;

/** The first column on 1.7. */
export const factLabel = 106;

/** Between Continue and the keyboard. */
export const aboveKeyboard = space.s16;

/** Supabase sends one code a minute to the same address. */
export const RESEND_SECONDS = 60;
