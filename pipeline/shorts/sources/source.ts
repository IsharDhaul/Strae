import type { ShortCredits } from '../../../src/lib/shapes.ts';

/** What the app shows under "From Strae", plus the clip's ID at its source. */
export type ClipCredit = ShortCredits['footage'][number] & { id: string };

/** A clip any footage source can offer. */
export type FoundClip = {
  source: 'pixabay';
  credit: ClipCredit;
  /** Where the license is written. Every clip needs one on record (PRD rule 5). */
  license: string;
  seconds: number;
  /** What the source says it shows: its title, tags and description. */
  about: string;
  /** The author asked that AI is not trained on it. */
  noAiTraining: boolean;
  file: { url: string; width: number; height: number; bytes: number };
};
