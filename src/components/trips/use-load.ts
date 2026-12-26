import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

import { DataError } from '@/lib/shapes';

type Loaded<T> = { data: T | null; error: DataError | null };

export function toDataError(error: unknown): DataError {
  if (error instanceof DataError) return error;
  console.error(error);
  return new DataError('failed');
}

/**
 * Loads each time the screen comes into view, so a trip changed elsewhere is never stale. What was
 * there stays on screen meanwhile, and stays if the new load fails. `load` must not change between
 * renders.
 */
export function useLoad<T>(load: () => Promise<T>) {
  const [loaded, setLoaded] = useState<Loaded<T>>({ data: null, error: null });
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const turn = ++latest.current;
    let next: Partial<Loaded<T>>;
    try {
      next = { data: await load(), error: null };
    } catch (error) {
      next = { error: toDataError(error) };
    }
    // A slow answer must not cover a newer one.
    if (turn === latest.current) setLoaded((before) => ({ ...before, ...next }));
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  return { ...loaded, reload };
}

/** What happened, in one sentence. `safe` says that nothing is lost. */
export function whatHappened({ reason }: DataError, safe: string): string {
  switch (reason) {
    case 'offline':
      return `The connection dropped. ${safe}`;
    case 'signed-out':
      return `You’re signed out. ${safe}`;
    default:
      return `Something went wrong on the way. ${safe}`;
  }
}
