// One trip for its screens: reads it, keeps the copy on this iPhone fresh, and falls back to that copy.

import { useCallback, useEffect, useState } from 'react';

import { deleteMap, saveMap } from '@/components/map/offline-map';
import { boundsOf, type Bounds, type Point } from '@/components/map/route-line';
import { sampleSavedCopy } from '@/components/trip/sample-source';
import { deleteSavedTrip, readSavedTrip, saveTrip, type SavedTrip } from '@/components/trip/saved-trip';
import { sourceFor } from '@/components/trip/trip-source';
import { useLoad } from '@/components/trips/use-load';
import { today } from '@/lib/dates';
import type { Trip } from '@/lib/shapes';

const DAY_MS = 24 * 60 * 60 * 1000;
/** A trip saves itself this many days before it starts. */
const SAVES_AHEAD = 7;

/** Around every stop of the trip, or around the middle of its city when there are none. */
export function areaOf(trip: Trip): Bounds {
  const stops = trip.plan?.days.flatMap(({ stops }) => stops) ?? [];
  const points = stops.flatMap(({ place }): Point[] => (place ? [[place.longitude, place.latitude]] : []));
  return boundsOf(points, 0.01) ?? cityArea(trip);
}

export function cityArea({ destination }: Trip): Bounds {
  const room = 0.03;
  const { longitude, latitude } = destination;
  return { ne: [longitude + room, latitude + room], sw: [longitude - room, latitude - room] };
}

function isSoon({ startsOn, endsOn }: Trip): boolean {
  if (startsOn === null || endsOn === null || endsOn < today()) return false;
  return Date.parse(startsOn) - Date.parse(today()) <= SAVES_AHEAD * DAY_MS;
}

export function useTrip(tripId: string) {
  const source = sourceFor(tripId);
  const { data, error, reload } = useLoad(
    useCallback(async () => {
      const [trip, myId] = await Promise.all([source.getTrip(tripId), source.getMyId()]);
      return { trip, myId };
    }, [source, tripId]),
  );
  const [saved, setSaved] = useState<SavedTrip | null>(null);

  // Quietly, each time a trip that is close loads.
  useEffect(() => {
    if (!data || source.isSample || !data.trip.mySettings.keepOffline || !isSoon(data.trip)) return;
    const { trip, myId } = data;
    Promise.all([saveTrip(myId, trip), saveMap(trip.id, areaOf(trip), false)]).catch((failure: unknown) =>
      console.error('The offline copy was not saved', failure),
    );
  }, [data, source]);

  useEffect(() => {
    if (!error || data) return;
    let isCurrent = true;
    const find = async () => {
      if (source.isSample) return sampleSavedCopy(tripId);
      return readSavedTrip(await source.getMyId(), tripId);
    };
    find().then(
      (copy) => {
        if (isCurrent) setSaved(copy);
      },
      // Signed out, so there is no copy to offer. The screen already says what went wrong.
      () => {},
    );
    return () => {
      isCurrent = false;
    };
  }, [error, data, source, tripId]);

  return { source, trip: data?.trip ?? null, myId: data?.myId ?? null, error, saved, reload };
}

/** Saves the plan, then the map. The map can fail alone, and the plan is still worth having. */
export async function keepOnPhone(trip: Trip, myId: string): Promise<{ hasMap: boolean }> {
  await saveTrip(myId, trip);
  try {
    await saveMap(trip.id, areaOf(trip), true);
    return { hasMap: true };
  } catch (error) {
    console.error('The offline map was not saved', error);
    return { hasMap: false };
  }
}

export async function removeFromPhone(tripId: string, myId: string): Promise<void> {
  await Promise.all([deleteSavedTrip(myId, tripId), deleteMap(tripId)]);
}
