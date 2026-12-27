import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { useEntry } from '@/hooks/use-entry';
import type { City } from '@/lib/cities';
import { getHome } from '@/lib/home';

/** The person's own home, read from this phone. Undefined while it is being read. */
export function useHome(): City | null | undefined {
  const id = useEntry().account?.id;
  const [home, setHome] = useState<City | null | undefined>(undefined);
  useFocusEffect(
    useCallback(() => {
      if (!id) return;
      let isHere = true;
      getHome(id).then(
        (city) => {
          if (isHere) setHome(city);
        },
        (error) => {
          console.warn('Home could not be read', error);
          if (isHere) setHome(null);
        },
      );
      return () => {
        isHere = false;
      };
    }, [id]),
  );
  return home;
}
