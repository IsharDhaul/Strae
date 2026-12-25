// Type tokens from DESIGN.md section 3. Three faces, each with one job:
// Newsreader is the brand voice, the system face is everything you read or
// press, and B612 Mono is times and flight data.
//
// Sizes are the iOS text styles, so Dynamic Type scales them. This file holds
// the scale only. Turning a face into a font family name happens where the
// fonts are loaded, in the app shell.

export type Face = 'newsreader' | 'system' | 'mono';

export type TypeStyle = {
  face: Face;
  /** Newsreader uses 400 and 450; the system face 400, 500 and 600 */
  weight: 400 | 450 | 500 | 600;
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
  /** Hints, footers, clip username and caption */
  footnote: { face: 'system', weight: 400, size: 13, lineHeight: 18 },
  /** Stat labels, clip location */
  caption: { face: 'system', weight: 400, size: 12, lineHeight: 16 },
  /** Map labels */
  caption2: { face: 'system', weight: 500, size: 11, lineHeight: 13 },
  /** Times, pass, receipt */
  data: { face: 'mono', weight: 400, size: 12, lineHeight: 16 },
  /** Numbers set as type, with a caption label under them. Never in boxes */
  number: { face: 'newsreader', weight: 400, size: 34, lineHeight: 40 },
} as const satisfies Record<string, TypeStyle>;

export type TypeName = keyof typeof type;

/** The mark and the wordmark only: Newsreader Italic 500. */
export const brandMark = { face: 'newsreader', weight: 500, italic: true } as const;
