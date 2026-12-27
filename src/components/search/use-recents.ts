import { useCallback, useEffect, useRef, useState } from 'react';

import { readRecents, writeRecents } from '@/components/search/recents-store';

/** Something opened from Search, or words that were searched for. */
export type Recent =
  | { kind: 'page'; id: string; name: string }
  | { kind: 'person'; id: string; username: string }
  | { kind: 'words'; words: string };

/** As many as the mock draws. */
const MOST_RECENTS = 3;

export const keyOf = (recent: Recent) =>
  recent.kind === 'words' ? `words ${recent.words.toLowerCase()}` : `${recent.kind} ${recent.id}`;

/** Newest first. Without them Search still works, so a failure is only noted. */
export function useRecents(personId: string | null) {
  const [recents, setRecents] = useState<Recent[]>([]);
  const latest = useRef<Recent[]>([]);

  useEffect(() => {
    let isCurrent = true;
    const show = (next: Recent[]) => {
      if (!isCurrent) return;
      latest.current = next;
      setRecents(next);
    };
    if (personId === null) {
      show([]);
    } else {
      readRecents(personId)
        .then((text) => show(text === null ? [] : (JSON.parse(text) as Recent[])))
        .catch((error: unknown) => {
          console.warn('Recent searches could not be read', error);
          show([]);
        });
    }
    return () => {
      isCurrent = false;
    };
  }, [personId]);

  const addRecent = useCallback(
    (recent: Recent) => {
      const key = keyOf(recent);
      const next = [recent, ...latest.current.filter((other) => keyOf(other) !== key)].slice(0, MOST_RECENTS);
      latest.current = next;
      setRecents(next);
      if (personId === null) return;
      writeRecents(personId, JSON.stringify(next)).catch((error: unknown) =>
        console.warn('A recent search was not kept', error),
      );
    },
    [personId],
  );

  return { recents, addRecent };
}
