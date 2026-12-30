import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';

import { useEntry } from '@/hooks/use-entry';
import { getHomes } from '@/lib/home';
import { currentHomes, pastHomes, type Homes } from '@/lib/homes';

/** The person's own homes, past ones too, read from this phone. Undefined while they are being read. */
export function useHomes(): Homes | null | undefined {
  const id = useEntry().account?.id;
  const [homes, setHomes] = useState<Homes | null | undefined>(undefined);
  useFocusEffect(
    useCallback(() => {
      if (!id) return;
      let isHere = true;
      getHomes(id).then(
        (found) => {
          // The same homes stay the same object, so coming back to a screen starts nothing again.
          if (isHere) setHomes((old) => (old && JSON.stringify(old) === JSON.stringify(found) ? old : found));
        },
        (error) => {
          console.warn('Home could not be read', error);
          if (isHere) setHomes(null);
        },
      );
      return () => {
        isHere = false;
      };
    }, [id]),
  );
  return homes;
}

/** The rings for the globe. Only ever for the person's own (PRD rule 20). */
export function useHomeRings(homes: Homes | null | undefined) {
  return useMemo(() => (homes ? { homes: currentHomes(homes), pastHomes: pastHomes(homes) } : {}), [homes]);
}
