import { useCallback, useEffect, useState } from 'react';

import { search } from '@/lib/data/search';
import type { SearchResults } from '@/lib/shapes';

/** Search waits for a pause, so it asks once per word and not once per letter. */
const TYPING_PAUSE_MS = 250;

type Answer = { words: string; results: SearchResults };

/** Searches as someone types. The last answer stays until the next one is in, so the list never blinks. */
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

  return { words, answer, error: failure?.words === words ? failure.error : null, retry };
}
