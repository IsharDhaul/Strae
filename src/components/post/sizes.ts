// Limits from PRD section 6.7, and sizes measured from mock screens 6.3 to 6.6.

export const clipRules = {
  minSeconds: 5,
  maxSeconds: 90,
  maxClips: 20,
  maxCaption: 150,
} as const;

export const pickGrid = {
  columns: 3,
  gap: 1,
  tick: 24,
  tickBorder: 1.5,
  /** Videos read from the library at a time */
  page: 60,
} as const;

export const editor = {
  previewHeight: 499,
  previewRatio: 9 / 16,
  stripHeight: 56,
  frames: 7,
  frameBorder: 3,
  /** The line that marks one moment, for a cover or a place */
  marker: 4,
  /** How far one VoiceOver swipe moves an end, in seconds */
  step: 1,
} as const;

export const detailsThumbnail = { width: 84, height: 119 } as const;
