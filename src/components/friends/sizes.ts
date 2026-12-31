// Sizes the mock draws on Friends, Find friends and a friend's page that src/constants does not list,
// measured from 7.3, 7.4 and 7.6.

import { radius, space } from '@/constants/layout';

/** The round button that turns a request down */
export const decline = { size: 30, icon: 12 } as const;
export const personRow = { height: 61, gap: 14 } as const;
export const searchField = { height: 44, icon: 18, padding: 14, gap: space.s8 } as const;
export const waysCard = { radius: radius.card, paddingX: space.s16, paddingY: space.s12, gap: 14, icon: 22 } as const;
export const cityChip = { height: 34, padding: 14, gap: space.s8 } as const;
export const cityPicture = 44;
export const rankWidth = 22;
export const sectionTop = space.s32;
/** Long enough that each letter doesn't ask the server */
export const typingPauseMs = 350;
