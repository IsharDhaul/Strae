// Sizes the mock draws on Search and on a place page that src/constants does not list. Measured from
// screens 3.1 to 3.4.

import { space } from '@/constants/layout';

export const searchField = { height: 44, icon: 18, gap: space.s8, padding: 14 } as const;
export const recentRow = 48;
/** The big photo, and the two under it: the first is a quarter wider. */
export const savedPhoto = { height: 250, radius: 24, padding: 18 } as const;
export const smallPhoto = { height: 150, gap: 10, wide: 1.25, padding: space.s16 } as const;
export const resultRow = { picture: 44, gap: 14, padding: 10 } as const;
export const suggestionPicture = { size: 56, radius: 12 } as const;
export const chip = { height: 34, padding: 14, gap: space.s8 } as const;
/** Where "Nothing for …" starts, under the field. */
export const missTop = 84;
export const sectionTop = 30;

export const placeHero = {
  height: 440,
  topShade: 120,
  bottomShade: 178,
  name: { fontSize: 44, lineHeight: 46 },
} as const;
export const fact = { label: 110, gap: 10, padding: 10, avatar: 24 } as const;
export const saveWidth = 56;
/** Two rows of three. The rest are behind "See all". */
export const clipsShown = 6;
