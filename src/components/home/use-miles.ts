// Counting miles by itself (mock 2.7 and 2.8). Location is asked for only from the miles sheet, and
// read only while the app is open: it is turned into a city on the phone and the point is dropped.

import * as Location from 'expo-location';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { findCity } from '@/lib/cities';
import { recordCityVisit } from '@/lib/data/globe';

/** `ask` has not been asked, `off` was refused, `on` is counting. */
export type Counting = 'ask' | 'off' | 'on';

const countingFor = ({ granted, canAskAgain }: Location.PermissionResponse): Counting =>
  granted ? 'on' : canAskAgain ? 'ask' : 'off';

async function recordWhereWeAre() {
  const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low });
  const city = findCity(coords.latitude, coords.longitude);
  if (city) await recordCityVisit(city.id);
}

/** `allowed` is false under 18, in sample mode and until the account is known: nothing is read then. */
export function useMiles(allowed: boolean, onCounted: () => void) {
  const [counting, setCounting] = useState<Counting>('ask');

  const count = useCallback(
    () =>
      Location.getForegroundPermissionsAsync()
        .then(async (permission) => {
          const next = countingFor(permission);
          setCounting(next);
          if (next !== 'on') return;
          await recordWhereWeAre();
          onCounted();
        })
        // No signal or no connection. The next time the app opens tries again.
        .catch((error: unknown) => console.warn('The city could not be counted', error)),
    [onCounted],
  );

  useEffect(() => {
    if (!allowed || Platform.OS === 'web') return;
    void count();
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') void count();
    });
    return () => listener.remove();
  }, [allowed, count]);

  const ask = useCallback(async () => {
    try {
      await Location.requestForegroundPermissionsAsync();
    } catch (error) {
      console.warn('Location could not be asked for', error);
    }
    await count();
  }, [count]);

  return { counting, ask };
}
