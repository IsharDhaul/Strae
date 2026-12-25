// Type tokens from DESIGN.md section 3. Three faces, each with one job:
// Newsreader is the brand voice, the system face is everything you read or
// press, and B612 Mono is times and flight data.
//
// Sizes are the iOS text styles, so Dynamic Type scales them. This file holds
// the scale only. fonts.ts turns a face into a font family name.

/** Each face with the weights it is used in. */
type FaceWeight =
  | { face: 'newsreader'; weight: 400 | 450 | 500 }
  | { face: 'system'; weight: 400 | 500 | 600 }
  | { face: 'mono'; weight: 400 };

export type TypeStyle = FaceWeight & {
  /** In points */
  size: number;
  lineHeight: number;
};

export const type = {
  /** Screen titles */
  largeTitle: { face: 'newsreader', weight: 400, size: 34, lineHeight: 40 },
  /** Questions, sheet headings */
  title1: { face: 'newsreader', weight: 400, size: 28, lineHeight: 33 },
  /** Section openers */
  title2: { face: 'newsreader', weight: 450, size: 22, lineHeight: 27 },
  /** Captions under the globe */
  title3: { face: 'newsreader', weight: 450, size: 19, lineHeight: 24 },
  /** Row titles that matter, buttons */
  headline: { face: 'system', weight: 600, size: 17, lineHeight: 22 },
  /** Running text, list rows */
  body: { face: 'system', weight: 400, size: 17, lineHeight: 22 },
  /** Chat */
  callout: { face: 'system', weight: 400, size: 16, lineHeight: 21 },
  /** Second lines */
  subhead: { face: 'system', weight: 400, size: 15, lineHeight: 20 },
  /** Medium buttons and text in the navigation bar */
  subheadStrong: { face: 'system', weight: 600, size: 15, lineHeight: 20 },
  /** Hints, footers, clip username and caption */
  footnote: { face: 'system', weight: 400, size: 13, lineHeight: 18 },
  /** Small buttons */
  footnoteStrong: { face: 'system', weight: 600, size: 13, lineHeight: 18 },
  /** Stat labels, clip location */
  caption: { face: 'system', weight: 400, size: 12, lineHeight: 16 },
  /** Map labels */
  caption2: { face: 'system', weight: 500, size: 11, lineHeight: 13 },
  /** Labels in the dock. Below the iOS text styles, like the system tab bar */
  dockLabel: { face: 'system', weight: 500, size: 10, lineHeight: 12 },
  /** The count on a badge */
  badge: { face: 'system', weight: 600, size: 11, lineHeight: 13 },
  /** The tiny boarding pass on the Plus sheet */
  passPreview: { face: 'mono', weight: 400, size: 7, lineHeight: 9 },
  /** Times, pass, receipt */
  data: { face: 'mono', weight: 400, size: 12, lineHeight: 16 },
  /** Numbers set as type, with a caption label under them. Never in boxes */
  number: { face: 'newsreader', weight: 400, size: 34, lineHeight: 40 },
} as const satisfies Record<string, TypeStyle>;

export type TypeName = keyof typeof type;

/** The mark and the wordmark only: Newsreader Italic 500. */
export const brandMark = { face: 'newsreader', weight: 500, italic: true } as const;

/** The wordmark at the top of Home, in points. */
export const wordmarkSize = 30;
