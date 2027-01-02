// Sizes and colours of the story cards. A card is drawn in its own points, a third of its pixels, so
// 360 by 640 is 1080 by 1920 on an iPhone. The pass, the receipt and the screens around them are
// measured from mock 6.7 to 6.11. The other six cards are not in the mock: they were built from
// their written descriptions and the design system.

import { colors } from '@/constants/colors';

/** Points per pixel of the finished picture. */
export const CARD_SCALE = 3;

export const story = { width: 360, height: 640 } as const;
export const link = { width: 400, height: 210 } as const;

export const ink = {
  /** Bone paper, and what is printed on it */
  paper: colors.ink,
  print: colors.bg,
  /** Printed labels: the print colour at 55% */
  faint: 'rgba(11, 12, 14, 0.55)',
  rule: 'rgba(11, 12, 14, 0.8)',
  /** Thermal paper is whiter than the pass */
  thermal: '#f4f1e8',
  /** Over the blurred photo, so the paper stands off it */
  dim: 'rgba(11, 12, 14, 0.45)',
  /** The grease pencil on the contact sheet */
  pencil: colors.heart,
  /** Film base, a step up from the black around it */
  film: colors.s1,
} as const;

/** How much the photo behind a paper card is blurred. */
export const backdropBlur = 24;

export const pass = { width: 272, radius: 10, padding: 18, tilt: '-2deg', notch: 14 } as const;
export const receipt = { width: 250, padding: 18, tilt: '1.2deg', tooth: 12.5 } as const;
export const tag = { width: 236, height: 430, corner: 44, hole: 22, tilt: '3deg', padding: 22 } as const;

/** The editor and Send it. */
export const editor = {
  /** The share of the screen's width the card takes while a style is being picked (6.8) */
  previewShare: 270 / 393,
  tile: 66,
  tileRadius: 16,
  tileGap: 10,
} as const;
