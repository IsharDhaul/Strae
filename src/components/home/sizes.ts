// Sizes the mock draws on Home that src/constants does not list, measured from 2.1 to 2.9.

import { radius, space } from '@/constants/layout';

/** Shares of the screen's width: the mock is 393 wide. */
export const globeShape = { height: 430 / 393, radius: 170 / 393, middle: 204 / 393 } as const;
export const mockWidth = 393;
/** How far below the status bar the globe starts */
export const globeTop = 15;
/** The plane's caption, this far above the foot of the globe */
export const captionHeight = 46;

export const nextPicture = { size: 64, radius: 14 } as const;
export const cityPicture = 44;
export const rankWidth = 22;
export const bars = { height: 74, tallest: 53, shortest: 4, gap: 5, radius: 3, years: 6 } as const;
export const inviteCard = { radius: radius.card, paddingX: space.s16, paddingY: space.s12 } as const;
export const bellDot = { size: 8, inset: 10 } as const;
export const pastMap = { height: 300, fade: 90, overlap: 34 } as const;
/** How long the globe has to turn before the sheet rises over it, in milliseconds */
export const sheetAfterTurn = 700;
/** More legs than this are summed up in one line */
export const legsShown = 5;
export const photoStrip = { across: 4, radius: radius.thumbnail } as const;
