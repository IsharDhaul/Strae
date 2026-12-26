import { useCallback, useEffect, useState } from 'react';

type Loaded<T> = { data: T | null; error: unknown; retry: () => void; setData: (data: T) => void };

/** Reads something when a screen or a sheet opens. Pass a `load` that keeps its identity. */
export function useLoaded<T>(load: () => Promise<T>): Loaded<T> {
  const [result, setResult] = useState<{ data: T | null; error: unknown }>({ data: null, error: null });
  const [tries, setTries] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    load().then(
      (data) => isCurrent && setResult({ data, error: null }),
      (error: unknown) => isCurrent && setResult({ data: null, error }),
    );
    return () => {
      isCurrent = false;
    };
  }, [load, tries]);

  const retry = useCallback(() => {
    setResult({ data: null, error: null });
    setTries((count) => count + 1);
  }, []);
  const setData = useCallback((data: T) => setResult({ data, error: null }), []);
  return { ...result, retry, setData };
}
