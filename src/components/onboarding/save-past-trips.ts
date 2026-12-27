import { addPastTrips, removePastTrip } from '@/lib/data/globe';
import { toSend, type FoundTrip } from '@/lib/photo-import/trips';
import type { City } from '@/lib/cities';
import type { NewPastTrip } from '@/lib/shapes';

/** The server takes this many at once. */
const most = 500;

/**
 * Saves the ticked trips and the places added by hand, in place of any saved from here before. Only
 * cities, months and numbers of days leave the phone.
 */
export async function savePastTrips(
  { trips, places, savedIds }: { trips: FoundTrip[]; places: City[]; savedIds: string[] },
  remember: (savedIds: string[]) => void,
): Promise<void> {
  // Remembered as it goes, so a try that fails half way can be made again without doubling anything.
  let old = savedIds;
  for (const id of savedIds) {
    await removePastTrip(id);
    old = old.filter((each) => each !== id);
    remember(old);
  }
  const all: NewPastTrip[] = [
    ...trips.filter(({ isOn }) => isOn).map(toSend),
    // A place with no dates: its days away can't be known, so they are left empty and not zero.
    ...places.map((city) => ({
      name: city.name,
      addedFrom: 'by-hand' as const,
      month: null,
      stops: [{ cityId: city.id, days: null }],
    })),
  ];
  const saved: string[] = [];
  for (let from = 0; from < all.length; from += most) {
    saved.push(...(await addPastTrips(all.slice(from, from + most))).map(({ id }) => id));
    remember([...saved]);
  }
}
