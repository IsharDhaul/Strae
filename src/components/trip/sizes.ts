// Sizes the mock draws on a trip that src/constants does not list. Measured from screens 4.4 to 4.9,
// 4.28, 9.7 and 11.6 to 11.18.

import { space } from '@/constants/layout';

export const planSheet = {
  /** From the safe area to the top of the sheet at full height */
  fullTop: 51,
  /** Share of the screen above the sheet at half height */
  halfShare: 318 / 852,
  radius: 34,
  paddingTop: 26,
  /** A throw carries it this many seconds further before it picks a height */
  throwSeconds: 0.18,
} as const;

export const dayTab = { height: 52, minWidth: 72, gap: space.s8 } as const;

export const stopRow = {
  time: 50,
  number: 26,
  gap: 10,
  thumbnail: 52,
  thumbnailRadius: 12,
  /** The row between two stops */
  walk: 30,
  dot: 2,
  dots: 6,
} as const;

/** After a bar's or club's name. Taller with large text */
export const ageLabel = { height: 17, paddingX: 5, radius: 5 } as const;

export const stopPhoto = 190;
/** The words on the left of a stop's facts */
export const factLabel = 90;

export const menu = { width: 250, radius: 26, row: 44, padding: 18, paddingY: 6 } as const;

export const settingsGroup = { margin: space.s16, title: space.s32, above: 26 } as const;

export const slider = {
  track: 4,
  knob: 28,
  knobHeld: 32,
  row: 44,
  notch: 2,
  /** Where the amount is, for someone who can't change it */
  mark: { width: 2, height: 12 },
} as const;

export const tick = 26;
export const badgeOffset = -3;
