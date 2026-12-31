// The person's own photos from a past trip (mock 2.4 and 2.5), found on the phone by the trip's month
// and each city's surroundings. Only the list is read: nothing is opened, saved or sent anywhere.

import { getPermissionsAsync } from 'expo-media-library';
import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { milesBetween } from '@/lib/cities';
import { getHomes } from '@/lib/home';
import { homesAt, isNearAny, type Homes } from '@/lib/homes';
import { askForPhotos, readPhotos } from '@/lib/photo-import/library';
import type { City, Day, PastTrip } from '@/lib/shapes';

/** A photo this close to a city's middle counts as taken there */
const MILES_AROUND_CITY = 30;

export type CityPhotos = { uris: string[]; from: Day; to: Day };
export type TripPhotos = {
  /** `ask` has not been asked, `off` was refused */
  access: 'ask' | 'off' | 'on';
  byCity: ReadonlyMap<number, CityPhotos>;
  show: () => void;
};

const dayOf = (time: number): Day => {
  const date = new Date(time);
  const two = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
};

/** Needs photo access already given. */
export async function findPhotos(trip: PastTrip, homes: Homes | null) {
  const [year, month] = (trip.month ?? '').split('-').map(Number);
  // A trip that starts late in its month runs on into the next.
  const window = {
    after: new Date(year, month - 1, 1).getTime(),
    before: new Date(year, month, 1 + (trip.days ?? 0)).getTime(),
  };
  // A photo from a place they lived in then is daily life.
  const homesThen = homes ? homesAt(homes, trip.month) : [];
  const cities: City[] = trip.stops.map((stop) => stop.city);
  const byCity = new Map<number, CityPhotos>();
  for await (const { photos } of readPhotos(window)) {
    for (const { id: uri, takenAt, place } of photos) {
      if (!place || isNearAny(homesThen, place)) continue;
      // The nearest stop, because two can be close enough to share a photo, as Kyoto and Osaka are.
      const city = cities.reduce((best, each) => (milesBetween(each, place) < milesBetween(best, place) ? each : best), cities[0]);
      if (!city || milesBetween(city, place) > MILES_AROUND_CITY) continue;
      const day = dayOf(takenAt);
      const found = byCity.get(city.id);
      if (found) {
        found.uris.push(uri);
        found.to = day;
      } else byCity.set(city.id, { uris: [uri], from: day, to: day });
    }
  }
  return byCity;
}

const NONE: ReadonlyMap<number, CityPhotos> = new Map();

/** `trip` is null when there is nothing to look for, as in a sample. Asks only when `show` is called. */
export function useTripPhotos(trip: PastTrip | null, accountId: string | null): TripPhotos {
  const [access, setAccess] = useState<TripPhotos['access']>('ask');
  const [found, setFound] = useState<{ id: string; byCity: ReadonlyMap<number, CityPhotos> } | null>(null);

  const read = useCallback(
    (ask: boolean) => {
      if (!trip?.month || !accountId || Platform.OS === 'web') return;
      const run = async () => {
        // Shows Apple's question the first time only, and then the permission says what was answered.
        if (ask) await askForPhotos();
        const { granted, canAskAgain, accessPrivileges } = await getPermissionsAsync(false, ['photo']);
        const allowed = granted || accessPrivileges === 'limited';
        setAccess(allowed ? 'on' : canAskAgain ? 'ask' : 'off');
        if (!allowed) return;
        setFound({ id: trip.id, byCity: await findPhotos(trip, await getHomes(accountId)) });
      };
      run().catch((error: unknown) => console.warn('The trip’s photos could not be read', error));
    },
    [trip, accountId],
  );

  useEffect(() => read(false), [read]);

  return {
    access,
    byCity: found && found.id === trip?.id ? found.byCity : NONE,
    show: () => read(true),
  };
}
