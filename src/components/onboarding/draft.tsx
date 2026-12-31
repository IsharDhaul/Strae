// What someone has entered so far during sign-up. Kept in memory only, never in the address of a
// screen or on the phone, so closing the app or being too young leaves nothing behind.

import { createContext, use, useMemo, useState, type ReactNode } from 'react';

import type { City } from '@/lib/cities';
import type { FoundTrip } from '@/lib/photo-import/trips';
import type { CodeAddress, Day } from '@/lib/shapes';

type Draft = {
  /** Where the last code went, and when */
  address: CodeAddress | null;
  sentAt: number;
  suggestedName: string;
  birthDate: Day | null;
  /** The sheet with the ways in shows the terms. Anyone who reaches a code screen another way has not seen them */
  sawTerms: boolean;
  /** What the photo import found, oldest first, with any changes made in the review */
  trips: FoundTrip[];
  /** Cities added by hand, in the order they were added */
  places: City[];
  /** Past trips already saved from here, so going back and changing one doesn't save it twice */
  savedIds: string[];
};

const empty: Draft = {
  address: null,
  sentAt: 0,
  suggestedName: '',
  birthDate: null,
  sawTerms: false,
  trips: [],
  places: [],
  savedIds: [],
};

type DraftValue = { draft: Draft; change: (changes: Partial<Draft>) => void; clear: () => void };

const DraftContext = createContext<DraftValue | null>(null);

export function DraftProvider({ children }: { children: ReactNode }) {
  const [draft, setDraft] = useState(empty);
  const value = useMemo(
    () => ({
      draft,
      change: (changes: Partial<Draft>) => setDraft((old) => ({ ...old, ...changes })),
      clear: () => setDraft(empty),
    }),
    [draft],
  );
  return <DraftContext value={value}>{children}</DraftContext>;
}

export function useDraft(): DraftValue {
  const value = use(DraftContext);
  if (!value) throw new Error('useDraft needs DraftProvider above it');
  return value;
}
