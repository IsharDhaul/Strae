import { useCallback, useEffect, useMemo, useState } from 'react';

import { idOf } from '@/components/place/subject';
import { search, searchOnPhone } from '@/lib/data/search';
import type { SearchResults } from '@/lib/shapes';

/** Search waits for a pause, so it asks once per word and not once per letter. */
const TYPING_PAUSE_MS = 250;

type Answer = { words: string; results: SearchResults };

/** `isComplete` is false for a city whose region and photo are still on their way. */
export type FoundPlace = SearchResults['places'][number] & { isComplete: boolean };

/**
 * Searches as someone types. Cities and countries come from the phone with every letter. The rest of the
 * last answer stays until the next one is in, so the list never blinks.
 */
export function useSearch(text: string) {
  const words = text.trim();
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [failure, setFailure] = useState<{ words: string; error: unknown } | null>(null);
  const [tries, setTries] = useState(0);

  // An empty field forgets the last answer, so the next search doesn't start with it.
  if (words === '' && (answer || failure)) {
    setAnswer(null);
    setFailure(null);
  }

  useEffect(() => {
    if (words === '') return;
    let isCurrent = true;
    const timer = setTimeout(() => {
      search(words).then(
        (results) => {
          if (!isCurrent) return;
          setAnswer({ words, results });
          setFailure(null);
        },
        (error: unknown) => {
          if (isCurrent) setFailure({ words, error });
        },
      );
    }, TYPING_PAUSE_MS);
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [words, tries]);

  const retry = useCallback(() => {
    setFailure(null);
    setTries((count) => count + 1);
  }, []);

  const places = useMemo(() => placesFor(words, answer), [words, answer]);

  return { words, places, answer, error: failure?.words === words ? failure.error : null, retry };
}

function placesFor(words: string, answer: Answer | null): FoundPlace[] {
  const answered = answer?.results.places ?? [];
  if (answer?.words === words) return answered.map((place) => ({ ...place, isComplete: true }));
  // A city that was already there keeps its photo while the next letters are typed.
  const known = new Map(answered.map((place) => [idOf(place.what), place]));
  return searchOnPhone(words).map((what) => {
    const before = known.get(idOf(what));
    return before ? { ...before, isComplete: true } : { what, myScore: null, isComplete: what.kind === 'country' };
  });
}
