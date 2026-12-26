// What the sample knows about one country on the user's own globe, for Been and the country page.

import type { City } from '../shapes';
import { state } from './state';

export function visitsIn(countryCode: string): { cities: City[]; years: number[] } {
  const trips = state.pastTrips.filter((trip) => trip.stops.some((stop) => stop.city.countryCode === countryCode));
  const cities = trips.flatMap((trip) => trip.stops.map((stop) => stop.city)).filter((city) => city.countryCode === countryCode);
  const years = trips.flatMap((trip) => (trip.month ? [Number(trip.month.slice(0, 4))] : []));
  return {
    cities: [...new Map(cities.map((city) => [city.id, city])).values()],
    years: [...new Set(years)].sort(),
  };
}
