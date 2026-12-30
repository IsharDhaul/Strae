// What onboarding's globe shows: lights for the cities of each trip, and routes out from where they
// lived then and back. Only ever drawn for the person themselves, because it shows where home is (PRD rule 20).

import type { GlobeProps } from '@/components/globe';
import { milesBetween, type City as ListedCity } from '@/lib/cities';
import { stopsOf, type FoundTrip } from '@/lib/photo-import/trips';
import type { City, TransportMode } from '@/lib/shapes';

type GlobeData = NonNullable<GlobeProps['data']>;
/** `modes` says how they got to each city, where the phone knows. Photos and places added by hand don't say. */
type Trip = {
  id: string;
  /** Where they lived then. Left out, the route has no way there or back */
  from?: ListedCity;
  cities: (ListedCity | City)[]; 
  modes?: (TransportMode | null)[];
};

/** Places this close together all show at once when the globe faces one of them. */
const sideMiles = 4000;

const shown = (city: ListedCity | City): City => ({ region: null, photo: null, ...city });

export function globeOf(trips: Trip[]): GlobeData {
  const lights = new Map<number, GlobeData['lights'][number]>();
  for (const { id, cities } of trips) {
    for (const city of cities) {
      const light = lights.get(city.id) ?? { city: shown(city), pastTripIds: [] };
      light.pastTripIds.push(id);
      lights.set(city.id, light);
    }
  }
  return {
    counts: { cities: 0, countries: 0, daysAway: null, miles: 0 },
    lights: [...lights.values()],
    rings: [],
    routes: trips.map(({ id, from, cities, modes = cities.map(() => null) }) => ({
      pastTripId: id,
      name: '',
      cities: (from ? [from, ...cities, from] : cities).map(shown),
      // Nobody is asked how they got home.
      modes: from ? [...modes, null] : modes.slice(1),
    })),
  };
}

export const tripsOnGlobe = (trips: FoundTrip[]): Trip[] =>
  trips.map((trip) => ({ id: trip.id, from: trip.from, cities: stopsOf(trip).map(({ city }) => city) }));

/** The middle of some places, for the globe to face. Null for none. */
function middleOf(places: { latitude: number; longitude: number }[]) {
  if (places.length === 0) return null;
  const radians = Math.PI / 180;
  let [x, y, z] = [0, 0, 0];
  for (const { latitude, longitude } of places) {
    x += Math.cos(latitude * radians) * Math.cos(longitude * radians);
    y += Math.cos(latitude * radians) * Math.sin(longitude * radians);
    z += Math.sin(latitude * radians);
  }
  return { latitude: Math.atan2(z, Math.hypot(x, y)) / radians, longitude: Math.atan2(y, x) / radians };
}

/** Faces as many of these places as one side of the Earth can show. */
export function bestView(places: { latitude: number; longitude: number }[]) {
  let most: typeof places = [];
  for (const place of places) {
    const near = places.filter((other) => milesBetween(place, other) < sideMiles);
    if (near.length > most.length) most = near;
  }
  return middleOf(most);
}
