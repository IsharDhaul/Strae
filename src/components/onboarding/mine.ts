// The person's own globe as the server has it, for the last two steps. It includes the trips just
// saved, and any they already had.

import type { City as ListedCity } from '@/lib/cities';
import { getPastTrips } from '@/lib/data/globe';

import type { Totals } from './counts';
import { bestView, globeOf } from './globe-data';

export type Mine = { totals: Totals; data: ReturnType<typeof globeOf>; facing: ReturnType<typeof bestView> };

export async function getMine(home: ListedCity | null): Promise<Mine> {
  const trips = await getPastTrips();
  const cities = new Map(trips.flatMap(({ stops }) => stops.map(({ city }) => [city.id, city])));
  const known = trips.flatMap(({ days }) => (days === null ? [] : [days]));
  const totals: Totals = {
    cities: cities.size,
    countries: new Set([...cities.values()].map(({ countryCode }) => countryCode)).size,
    daysAway: trips.length > 0 && known.length === 0 ? null : known.reduce((sum, days) => sum + days, 0),
  };
  const data = globeOf(
    trips.map(({ id, stops }) => ({ id, cities: stops.map(({ city }) => city), modes: stops.map(({ mode }) => mode) })),
    home,
  );
  return {
    totals,
    data: { ...data, counts: { ...totals, miles: 0 } },
    facing: bestView([...(home ? [home] : []), ...cities.values()]),
  };
}
