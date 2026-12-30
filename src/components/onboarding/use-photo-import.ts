// Reads the whole photo library first, asks about places someone seems to have lived, and only then
// works out the trips. They are shown one at a time, slowly enough to watch.

import { selectionAsync } from 'expo-haptics';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { isNearAny, type Homes, type OtherHome } from '@/lib/homes';
import { askForPhotos, readPhotos, type PhotoAccess } from '@/lib/photo-import/library';
import { findLived, type LivedPlace } from '@/lib/photo-import/lived';
import { makeCityNamer, type Photo } from '@/lib/photo-import/photo';
import { findTrips, type Found, type FoundTrip } from '@/lib/photo-import/trips';

type Import = {
  phase: 'reading' | 'asking' | 'showing' | 'done' | 'failed';
  access: PhotoAccess;
  total: number;
  read: number;
  /** Places to ask about, when `phase` is `asking` */
  lived: LivedPlace[];
  /** What the trips are worked out from, once that is known */
  homes: Homes | null;
  /** Oldest first, and near misses too once `phase` is `done` */
  trips: FoundTrip[];
  skipped: Found['skipped'];
};

const nothing: Import = {
  phase: 'reading',
  access: 'all',
  total: 0,
  read: 0,
  lived: [],
  homes: null,
  trips: [],
  skipped: { nearHome: 0, withoutPlace: 0 },
};

/** From the mock: about twelve seconds for eight trips. A longer line moves faster. */
const paceMs = (waiting: number) => (waiting < 5 ? 1500 : waiting < 12 ? 900 : 350);
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function usePhotoImport(saved: Homes | null | undefined, onDone: (trips: FoundTrip[]) => void) {
  const [state, setState] = useState(nothing);
  const [run, setRun] = useState(0);
  const [nameCity] = useState(makeCityNamer);
  const photos = useRef<Photo[]>([]);
  const isHurried = useRef(false);
  // `saved` is only read again when the screen is opened, so the newest answer is kept here too.
  const answered = useRef<OtherHome[] | null>(null);
  const latest = useRef({ saved, onDone });
  useEffect(() => {
    latest.current = { saved, onDone };
  }, [saved, onDone]);

  const mainId = saved?.main.id;
  useEffect(() => {
    if (mainId === undefined) return;
    let isHere = true;
    const read = async () => {
      const access = await askForPhotos();
      if (!isHere) return;
      setState({ ...nothing, access });
      const all: Photo[] = [];
      for await (const { photos: page, total } of readPhotos()) {
        if (!isHere) return;
        for (const photo of page) {
          all.push(photo);
          // Named as they arrive, so nothing after this makes anyone wait.
          if (photo.place) nameCity(photo.place);
        }
        setState((old) => ({ ...old, total, read: all.length }));
      }
      const known = latest.current.saved;
      if (!isHere || !known) return;
      const homes = answered.current ? { ...known, others: answered.current } : known;
      photos.current = all;
      const told = homes.others.map(({ city }) => city);
      const lived = findLived(all, homes.main, nameCity).filter(({ city }) => !isNearAny(told, city));
      setState((old) => ({ ...old, homes, lived, phase: lived.length > 0 ? 'asking' : 'showing' }));
    };
    read().catch((error) => {
      console.warn('The photos could not be read', error);
      if (isHere) setState((old) => ({ ...old, phase: 'failed' }));
    });
    return () => {
      isHere = false;
    };
  }, [mainId, nameCity, run]);

  const { phase, homes } = state;
  useEffect(() => {
    if (phase !== 'showing' || !homes) return;
    let isHere = true;
    isHurried.current = false;
    const show = async () => {
      const { trips, skipped } = findTrips(photos.current, homes, nameCity);
      setState((old) => ({ ...old, skipped, trips: [] }));
      const line = trips.filter(({ isOn }) => isOn);
      for (let shown = 1; shown <= line.length && isHere && !isHurried.current; shown += 1) {
        setState((old) => ({ ...old, trips: line.slice(0, shown) }));
        if (Platform.OS !== 'web') void selectionAsync();
        // A tap hurries it, and shouldn't have to wait for the trip on screen.
        const until = Date.now() + paceMs(line.length - shown);
        while (isHere && !isHurried.current && Date.now() < until) await wait(50);
      }
      if (!isHere) return;
      setState((old) => ({ ...old, trips, phase: 'done' }));
      latest.current.onDone(trips);
    };
    show().catch((error) => {
      console.warn('The trips could not be worked out', error);
      if (isHere) setState((old) => ({ ...old, phase: 'failed' }));
    });
    return () => {
      isHere = false;
    };
  }, [homes, nameCity, phase]);

  const hurry = useCallback(() => {
    isHurried.current = true;
  }, []);
  const again = useCallback(() => {
    setState(nothing);
    setRun((old) => old + 1);
  }, []);
  /** Opens the question about places lived in, with what they said before. */
  const ask = useCallback(() => setState((old) => ({ ...old, lived: [], phase: 'asking' })), []);
  const answer = useCallback((others: OtherHome[]) => {
    answered.current = others;
    setState((old) => (old.homes ? { ...old, homes: { ...old.homes, others }, phase: 'showing' } : old));
  }, []);
  return { ...state, hurry, again, ask, answer };
}
