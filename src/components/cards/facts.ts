// Turns what the database and this phone know about a finished trip into what its cards print. No
// screen and no request in it, so facts.test.ts can check it with made-up trips.

import { homesAt, isNearAny, mainCityOf, startOf, type Homes, type StartedFrom } from '@/lib/homes';
import type { City, Day, PastTrip } from '@/lib/shapes';

import type { TripFacts } from './data';
import { PHOTOS_ON_SHEET } from './designs';

export type Known = {
  /** Read from this phone. Null when it has none, or they could not be read */
  homes: Homes | null;
  mainCity: City | null;
  started: StartedFrom | null;
  /** The photo they picked for the trip */
  chosen: string | null;
  /** Everyone on the trip, them included. Null for a trip not planned in Strae */
  members: number | null;
  /** Their own photos by city. Null without photo access */
  found: ReadonlyMap<number, { uris: string[]; from: Day; to: Day }> | null;
};

export function tripFactsFrom(trip: PastTrip, { homes, mainCity, started, chosen, members, found }: Known): TripFacts {
  const cities = trip.stops.flatMap(({ city }) => (found?.get(city.id) ? [found.get(city.id)!] : []));
  const uris = cities.flatMap((city) => city.uris);

  const first = trip.stops[0]?.city;
  // Nothing within 50 miles of a home they had then is a trip away, so there is no way there to show.
  const home = homes && mainCity && first && !isNearAny(homesAt(homes, trip.month), first)
    ? mainCityOf(homes, mainCity, startOf(homes, started ?? { trips: {}, days: {} }, trip.id, trip.month))
    : null;

  const sheet = spread(uris, PHOTOS_ON_SHEET);
  // The one they picked for the trip, or else the one Trips shows for it.
  const most = [...cities].sort((a, b) => b.uris.length - a.uris.length)[0];
  const picked = chosen ?? most?.uris[Math.floor(most.uris.length / 2)] ?? null;
  let favourite: number | null = null;
  if (picked !== null && sheet.length === PHOTOS_ON_SHEET) {
    favourite = sheet.indexOf(picked);
    if (favourite === -1) {
      favourite = 2;
      sheet[favourite] = picked;
    }
  }

  return {
    trip,
    start: home && { name: home.name, latitude: home.latitude, longitude: home.longitude },
    dates: cities.length > 0 ? { from: cities.map((city) => city.from).sort()[0], to: cities.map((city) => city.to).sort().at(-1)! } : null,
    friends: members === null ? null : members - 1,
    decidedBy: members !== null && members > 1 ? 'group-vote' : 'you',
    photoCount: found ? uris.length : null,
    photos: sheet,
    favourite,
    cover: picked ?? first?.photo?.url ?? null,
    bestDay: null,
    plan: null,
    // Only cities have scores so far, so a trip's cities stand in for its places.
    places: trip.stops
      .flatMap(({ city, score }) => (score === null ? [] : [{ name: city.name, city: city.country, score, picture: city.photo?.url ?? null }]))
      .sort((a, b) => b.score - a.score),
  };
}

/** `count` of them, evenly through the list, so a sheet covers the whole trip. */
export function spread<T>(all: readonly T[], count: number): T[] {
  if (all.length <= count) return [...all];
  return Array.from({ length: count }, (_, index) => all[Math.round((index * (all.length - 1)) / (count - 1))]);
}
