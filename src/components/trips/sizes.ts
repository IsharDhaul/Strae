// Sizes the mock draws on the Trips screens that src/constants does not list. Measured from
// screens 4.1 to 4.3, 4.14 and 4.27.

import { radius, space } from '@/constants/layout';

/** The next trip, with its photograph. */
export const nextTrip = { height: 236, radius: radius.heroPhoto, padding: 18, paddingBottom: space.s16, corner: 14 } as const;
/** "51 days", on the photograph. */
export const countdown = { height: 30, padding: space.s12 } as const;
/** The red dot beside "1 vote open". */
export const voteDot = 8;

/** Trips still ahead have a bigger picture than the ones that are over. */
export const tripThumbnail = { size: 72, radius: radius.field } as const;
export const rowPadding = 14;

export const avatars = {
  large: { size: 28, step: 21 },
  small: { size: 24, step: 18 },
  ring: 2,
  /** More people than this become "+8". */
  shown: 4,
} as const;

/** The strip at the bottom of Trips. */
export const wantCard = { width: 150, height: 190, gap: 10 } as const;
/** On Want to go, the two newest are tall and the rest are short. */
export const wantPhoto = { tall: 190, short: 120, tallCount: 2, gap: space.s12, padding: space.s16, paddingBottom: space.s12 } as const;

export const month = {
  day: 44,
  weekday: space.s24,
  /** The grid reaches a little past the text on each side, so the numbers line up with it. */
  outset: 6,
} as const;

/** What the year button opens. Few enough that nothing has to scroll. */
export const years = { perRow: 5, back: 32, ahead: 2 } as const;

/** DESIGN.md section 7: a field is a label, a 22 pt value and a hairline. */
export const field = { value: { fontSize: 22, lineHeight: 27 }, padding: space.s12, result: 44 } as const;

/** The gap between the status bar and the top of the New trip sheet. */
export const sheetTop = 3;

/** How dark the foot of a photograph gets, so words on it can be read. */
export const shadeOpacity = 0.72;
/** From the round buttons to the large title. */
export const titleTop = 10;
/** How far you scroll before the large title gives way to the small one. */
export const titleCollapse = 40;
