// The clips being prepared, from picking to Post. Kept while the Post a clip screens are open.

import { createContext, use, useState, type ReactNode } from 'react';

import type { City, Place } from '@/lib/shapes';

import type { LibraryVideo } from './library';
import { clipRules } from './sizes';

/** Every second here counts from the start of the original video, so a new trim breaks nothing. */
export type Draft = {
  video: LibraryVideo;
  start: number;
  end: number;
  /** Null uses the first frame. */
  cover: number | null;
  caption: string;
  city: City | null;
  places: { place: Place; second: number }[];
  confirmed: boolean;
};

type Drafts = {
  drafts: Draft[];
  /** Adds a clip at the end, or takes it out. */
  toggle: (video: LibraryVideo) => void;
  update: (id: string, changes: Partial<Omit<Draft, 'video'>>) => void;
};

const DraftsContext = createContext<Drafts | null>(null);

export function DraftsProvider({ children }: { children: ReactNode }) {
  const [drafts, setDrafts] = useState<Draft[]>([]);

  const toggle = (video: LibraryVideo) =>
    setDrafts((old) => {
      if (old.some((draft) => draft.video.id === video.id)) {
        return old.filter((draft) => draft.video.id !== video.id);
      }
      return old.length < clipRules.maxClips ? [...old, newDraft(video)] : old;
    });

  const update: Drafts['update'] = (id, changes) =>
    setDrafts((old) => old.map((draft) => (draft.video.id === id ? { ...draft, ...changes } : draft)));

  return <DraftsContext value={{ drafts, toggle, update }}>{children}</DraftsContext>;
}

export function useDrafts(): Drafts {
  const value = use(DraftsContext);
  if (!value) throw new Error('useDrafts needs the DraftsProvider in src/app/post/_layout.tsx');
  return value;
}

/** Counted from where the trimmed clip starts, and never outside it. */
export function secondInClip({ start, end }: Draft, second: number): number {
  return Math.min(Math.max(second, start), end) - start;
}

function newDraft(video: LibraryVideo): Draft {
  return { video, start: 0, end: video.seconds, cover: null, caption: '', city: null, places: [], confirmed: false };
}
