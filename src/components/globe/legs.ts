import { isFlight } from '@/lib/flights';
import type { City, Globe as GlobeData, TransportMode } from '@/lib/shapes';

export type Leg = { from: City; to: City; mode: TransportMode | null; pastTripId: string };

/** Every hop between two cities of a trip, in order. Each one is a line on the globe. */
export function legsOf(routes: GlobeData['routes']): Leg[] {
  return routes.flatMap(({ cities, modes, pastTripId }) =>
    cities.slice(1).map((to, i) => ({ from: cities[i], to, mode: modes[i] ?? null, pastTripId })),
  );
}

/** The ones the plane flies and the caption names. */
export const flightsOf = (legs: Leg[]): Leg[] => legs.filter(({ from, to, mode }) => isFlight(from, to, mode));
