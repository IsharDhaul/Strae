// Reads the photo library and hands over the trips one at a time, slowly enough to watch. Reading
// is much quicker than showing, so trips wait in a line.

import { selectionAsync } from 'expo-haptics';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import type { City } from '@/lib/cities';
import { askForPhotos, readPhotos, type PhotoAccess } from '@/lib/photo-import/library';
import { makeTripFinder, type FoundTrip } from '@/lib/photo-import/trips';

type Import = {
  phase: 'reading' | 'done' | 'failed';
  access: PhotoAccess;
  total: number;
  /** Photos read by the time the newest trip was found */
  read: number;
  /** Oldest first */
  trips: FoundTrip[];
  skipped: { nearHome: number; withoutPlace: number };
};

const nothing: Import = {
  phase: 'reading',
  access: 'all',
  total: 0,
  read: 0,
  trips: [],
  skipped: { nearHome: 0, withoutPlace: 0 },
};

/** From the mock: about twelve seconds for eight trips. A longer line moves faster. */
const paceMs = (waiting: number) => (waiting < 5 ? 1500 : waiting < 12 ? 900 : 350);
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function usePhotoImport(home: City | null | undefined, onDone: (trips: FoundTrip[]) => void) {
  const [state, setState] = useState(nothing);
  const [run, setRun] = useState(0);
  const isHurried = useRef(false);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  }, [onDone]);

  useEffect(() => {
    if (!home) return;
    let isHere = true;
    const change = (changes: Partial<Import>) => {
      if (isHere) setState((old) => ({ ...old, ...changes }));
    };
    const line: { trip: FoundTrip; read: number }[] = [];
    let isRead = false;
    isHurried.current = false;

    const read = async () => {
      const access = await askForPhotos();
      change({ ...nothing, access });
      const finder = makeTripFinder(home);
      let count = 0;
      for await (const { photos, total } of readPhotos()) {
        if (!isHere) return;
        for (const photo of photos) {
          count += 1;
          const trip = finder.add(photo);
          if (trip) line.push({ trip, read: count });
        }
        change({ total, skipped: { ...finder.skipped }, ...(line.length === 0 ? { read: count } : {}) });
      }
      const last = finder.finish();
      if (last) line.push({ trip: last, read: count });
      isRead = true;
    };

    const show = async () => {
      const trips: FoundTrip[] = [];
      while (isHere && !(isRead && line.length === 0)) {
        const next = line.shift();
        if (!next) {
          await wait(50);
          continue;
        }
        trips.push(next.trip);
        if (isHurried.current) continue;
        change({ trips: [...trips], read: next.read });
        if (Platform.OS !== 'web') void selectionAsync();
        // A tap hurries it, and shouldn't have to wait for the trip on screen.
        const until = Date.now() + paceMs(line.length);
        while (isHere && !isHurried.current && Date.now() < until) await wait(50);
      }
      if (!isHere) return;
      setState((old) => ({ ...old, trips, read: old.total, phase: 'done' }));
      done.current(trips);
    };

    Promise.all([read(), show()]).catch((error) => {
      console.warn('The photos could not be read', error);
      change({ phase: 'failed' });
      isHere = false;
    });
    return () => {
      isHere = false;
    };
  }, [home, run]);

  const hurry = useCallback(() => {
    isHurried.current = true;
  }, []);
  const again = useCallback(() => {
    setState(nothing);
    setRun((old) => old + 1);
  }, []);
  return { ...state, hurry, again };
}
