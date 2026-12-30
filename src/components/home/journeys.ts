// The legs only this phone can work out: from where someone lived then to a trip, and back. Used for
// miles and for the routes on Home's globe. None of it is ever sent anywhere (PRD rule 20).

import { milesBetween, type City as ListedCity } from '@/lib/cities';
import { homesAt, isNearAny, mainCityOf, startOf, type Homes, type StartedFrom } from '@/lib/homes';
import type { City, Day, Globe, Miles, Month, PastTrip, TransportMode } from '@/lib/shapes';

export type MileRow = {
  from: string;
  to: string;
  miles: number;
  mode: TransportMode | null;
  loggedOn: Day;
};

/** What the phone knows about home. */
export type Starts = { homes: Homes; mainCity: City; started: StartedFrom };

function mainCityFor({ homes, mainCity, started }: Starts, journey: string, month: Month | null): City {
  const city: ListedCity = mainCityOf(homes, mainCity, startOf(homes, started, journey, month));
  return city.id === mainCity.id ? mainCity : { region: null, photo: null, ...city };
}

/** The city-to-city legs, plus the way from where they lived then to a trip and back. */
export function allMileRows({ legs, mainCityLegs }: Miles, starts: Starts | null): MileRow[] {
  const rows: (MileRow & { order: number })[] = legs.map(({ from, to, miles, mode, loggedOn }) => ({
    from: from.name,
    to: to.name,
    miles,
    mode,
    loggedOn,
    order: 1,
  }));
  if (starts) {
    for (const { direction, city, mode, loggedOn, journey, month } of mainCityLegs) {
      // Nothing this close to a home they had then is counted or shown.
      if (isNearAny(homesAt(starts.homes, month), city)) continue;
      const mainCity = mainCityFor(starts, journey, month);
      const miles = Math.round(milesBetween(mainCity, city));
      if (miles === 0) continue;
      const out = direction === 'out';
      const [from, to] = out ? [mainCity, city] : [city, mainCity];
      rows.push({ from: from.name, to: to.name, miles, mode, loggedOn, order: out ? 0 : 2 });
    }
  }
  return rows
    .sort((a, b) => b.loggedOn.localeCompare(a.loggedOn) || a.order - b.order)
    .map(({ order, ...row }) => row);
}

/**
 * The plane flies the oldest trip first, and each one starts and ends in the main city of where they
 * lived then, when the phone knows it, so a trip to one city still has a way there.
 */
export function routesOf(trips: PastTrip[], starts: Starts | null): Globe['routes'] {
  return [...trips].reverse().flatMap(({ id, name, month, stops }) => {
    const cities = stops.map((stop) => stop.city);
    // How they got to each city after the first, which decides what the plane flies.
    const modes = stops.slice(1).map((stop) => stop.mode);
    if (starts && cities.length > 0) {
      const mainCity = mainCityFor(starts, id, month);
      if (cities[0].id !== mainCity.id) {
        cities.unshift(mainCity);
        modes.unshift(stops[0].mode);
      }
      if (cities[cities.length - 1].id !== mainCity.id) {
        cities.push(mainCity);
        // Nobody is asked how they got home.
        modes.push(null);
      }
    }
    return cities.length > 1 ? [{ pastTripId: id, name, cities, modes }] : [];
  });
}
