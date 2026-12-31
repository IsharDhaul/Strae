// The one photo that stands for each past trip: the one they picked, or else one of their own found
// on the phone, or else the city's. Nothing here asks for photo access. The search runs only if it
// was given before, and Apple's picker needs none, because it hands over only what was chosen.

import { launchImageLibraryAsync } from 'expo-image-picker';
import { getPermissionsAsync } from 'expo-media-library';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Platform } from 'react-native';

import { findPhotos } from '@/components/home/trip-photos';
import { deleteChosenPhoto, readChosenPhoto, saveChosenPhoto } from '@/components/trips/chosen-photo';
import { getHomes } from '@/lib/home';
import type { PastTrip, Photo } from '@/lib/shapes';

type Uris = Record<string, string | undefined>;

export type PastTripPhotos = {
  photoOf: (trip: PastTrip) => Photo | null;
  /** Opens Apple's picker, or first asks what to do when they had picked one already */
  change: (trip: PastTrip) => void;
};

// Kept until the app closes, so coming back to Trips doesn't search the library again.
const foundBefore = new Map<string, string>();

/** Pass null until the trips have loaded. The array must stay the same between renders. */
export function usePastTripPhotos(trips: PastTrip[] | null, accountId: string | null): PastTripPhotos {
  const [chosen, setChosen] = useState<Uris>({});
  const [found, setFound] = useState<Uris>({});

  useEffect(() => {
    if (!trips || !accountId) return;
    let isStopped = false;
    const run = async () => {
      const picked: Uris = {};
      for (const { id } of trips) picked[id] = (await readChosenPhoto(accountId, id)) ?? undefined;
      if (isStopped) return;
      setChosen(picked);

      if (!(await maySeePhotos())) return;
      const homes = await getHomes(accountId);
      // One at a time, so a long list never floods the photo library.
      for (const trip of trips) {
        if (isStopped) return;
        if (!trip.month) continue;
        const key = `${accountId} ${trip.id}`;
        const uri = foundBefore.get(key) ?? middleOf(await findPhotos(trip, homes));
        if (!uri) continue;
        foundBefore.set(key, uri);
        if (!isStopped) setFound((before) => ({ ...before, [trip.id]: uri }));
      }
    };
    run().catch((error: unknown) => console.warn('The photos of past trips could not be read', error));
    return () => {
      isStopped = true;
    };
  }, [trips, accountId]);

  const photoOf = useCallback(
    (trip: PastTrip): Photo | null => {
      const own = chosen[trip.id] ?? found[trip.id];
      return own ? { url: own, credit: null } : (trip.stops[0]?.city.photo ?? null);
    },
    [chosen, found],
  );

  const change = useCallback(
    (trip: PastTrip) => {
      if (!accountId) return;
      const attempt = (work: () => Promise<void>) => {
        const run = async () => {
          await work();
          const uri = (await readChosenPhoto(accountId, trip.id)) ?? undefined;
          setChosen((before) => ({ ...before, [trip.id]: uri }));
        };
        run().catch((error: unknown) => {
          console.error(error);
          if (Platform.OS !== 'web') {
            Alert.alert('That didn’t save', 'Your trip is safe. Try the photo again.', undefined, { userInterfaceStyle: 'dark' });
          }
        });
      };
      const pick = () =>
        attempt(async () => {
          const uri = await pickPhoto();
          if (uri) await saveChosenPhoto(accountId, trip.id, uri);
        });

      // React Native has no alert in a browser, where we only check screens.
      if (!chosen[trip.id] || Platform.OS === 'web') {
        pick();
        return;
      }
      Alert.alert(
        `Photo for ${trip.name}`,
        undefined,
        [
          { text: 'Choose another photo', onPress: pick },
          {
            text: 'Remove this photo',
            style: 'destructive',
            onPress: () => attempt(() => deleteChosenPhoto(accountId, trip.id)),
          },
          { text: 'Cancel', style: 'cancel' },
        ],
        { userInterfaceStyle: 'dark' },
      );
    },
    [accountId, chosen],
  );

  return { photoOf, change };
}

async function maySeePhotos(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const { granted, accessPrivileges } = await getPermissionsAsync(false, ['photo']);
  return granted || accessPrivileges === 'limited';
}

/** From the middle of the city with the most photos. The first and last are often an airport. */
function middleOf(byCity: Awaited<ReturnType<typeof findPhotos>>): string | undefined {
  const [most] = [...byCity.values()].sort((a, b) => b.uris.length - a.uris.length);
  return most?.uris[Math.floor(most.uris.length / 2)];
}

/** Null when they close it without choosing. Apple's own step after it moves and crops to a square. */
async function pickPhoto(): Promise<string | null> {
  const { assets } = await launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, quality: 0.8 });
  return assets?.[0]?.uri ?? null;
}
