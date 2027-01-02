// The photo builder's own limits. The model, prices and call limits are the shorts builder's.

export const photos = {
  /** How many a person chooses from. */
  choices: 3,
  /** How many photos Gemini looks at for one place before giving up. */
  maxLooks: 12,
  /** The long side of the version Pixabay gives everyone. A smaller original would be blurry. */
  longSide: 1280,
} as const;
