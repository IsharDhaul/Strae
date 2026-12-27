// Sizes the mock draws in a trip's chat that src/constants does not list. Measured from screens 4.10
// to 4.13, 8.1, 9.10 and 9.11.

import { space } from '@/constants/layout';

export const bubble = { maxWidth: 262, radius: 19, paddingX: 13, paddingY: 9, avatar: 28, gap: space.s8, below: space.s4 } as const;
/** From the screen edge to a name, which lines up with the words in the bubble under it. */
export const nameInset = 60;

export const card = { padding: space.s12, photo: 64, photoRadius: 14, avatarRing: 2 } as const;
/** One per person. */
export const bar = { height: 4, gap: space.s4, radius: 2 } as const;
export const resultIcon = 18;

export const suggestion = { mark: 22, letter: 14, tick: 24, tickBorder: 1.5, row: 50 } as const;

export const composer = { height: 40, gap: space.s8, side: space.s12, above: 14, below: space.s12, mostLines: 5 } as const;
/** The top of the page fades out under the round buttons, over this much more than their height. */
export const headerFade = space.s24;

export const banner = { radius: 18, paddingX: 14 } as const;
export const searchField = { height: 44, icon: 18 } as const;
export const addIcon = 26;
/** The words on the left of the vote's rules */
export const ruleLabel = 96;
