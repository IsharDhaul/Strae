// Sizes the mock draws on Profile and a friend's page that src/constants does not list, measured
// from 7.1, 7.2 and 7.6.

import { radius, space } from '@/constants/layout';

/** Shares of the screen's width: the mock is 393 wide. The page covers the foot of the globe. */
export const globeShape = { height: 249 / 393, radius: 144 / 393, middle: 190 / 393 } as const;
export const avatar = {
  size: 86,
  /** How far it reaches up over the globe */
  rise: 55,
  /** A ring in the page's colour around it, which sets it off from the globe */
  edge: 3,
  /** The initials are the system face, larger than any text style */
  initials: { fontSize: 28, lineHeight: 34 },
} as const;
export const visibilityCard = { radius: radius.card, paddingX: 14, paddingY: space.s12, gap: space.s12 } as const;
export const tripTile = { hero: 164, small: 150, gap: 10, padding: space.s16, paddingBottom: 14 } as const;
/** The round Done button on Edit profile */
export const doneButton = 38;
export const tabsTop = space.s24;
/** A count's number over its label */
export const countGap = 2;
