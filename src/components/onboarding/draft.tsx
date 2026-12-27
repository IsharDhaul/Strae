// What someone has entered so far during sign-up. Kept in memory only, never in the address of a
// screen or on the phone, so closing the app or being too young leaves nothing behind.

import { createContext, use, useMemo, useState, type ReactNode } from 'react';

import type { CodeAddress, Day } from '@/lib/shapes';

type Draft = {
  /** Where the last code went, and when */
  address: CodeAddress | null;
  sentAt: number;
  suggestedName: string;
  birthDate: Day | null;
  /** The sign-up sheet shows the terms. "I have an account" goes past it */
  sawTerms: boolean;
};

const empty: Draft = { address: null, sentAt: 0, suggestedName: '', birthDate: null, sawTerms: false };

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
