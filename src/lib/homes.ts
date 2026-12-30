// Where someone lived, and when: which home a trip starts from, and what is too close to one to count.
// Only works things out. `home.ts` keeps the answers, on this phone only (PRD rule 20).

import { citiesWithin, milesBetween, type City } from './cities';
import metros from './cities/metros.json' with { type: 'json' };
import type { Day, Month } from './shapes';

/** Nothing this close to home is counted or shown (PRD rule 20). */
export const MILES_AROUND_HOME = 50;

const thousandsAround: Record<string, number | undefined> = metros;

type Point = { latitude: number; longitude: number };

/** Months are rough and both count in full. No `to` means they live there now. */
export type OtherHome = { city: City; from: Month | null; to: Month | null };

export type Homes = {
  /** The first of their current homes */
  main: City;
  /** Past homes, and at most one more that they have now */
  others: OtherHome[];
};

/** The one or two homes they have now, the main one first. */
export function currentHomes({ main, others }: Homes): City[] {
  return [main, ...others.filter(({ to }) => to === null).map(({ city }) => city)];
}

const pastHomesIn = ({ others }: Homes, month: Month | null) =>
  others.filter(
    ({ from, to }) => month !== null && to !== null && (from === null || from <= month) && month <= to,
  );

/** Every home that hides what is near it in a month: the ones they have now always do (PRD section 6.5). */
export function homesAt(homes: Homes, month: Month | null): City[] {
  return [...currentHomes(homes), ...pastHomesIn(homes, month).map(({ city }) => city)];
}

/** The home a trip in that month started from, when nothing else says. Where they had moved last, or the main one. */
export function homeThen(homes: Homes, month: Month | null): City {
  const [latest] = pastHomesIn(homes, month).sort((a, b) => (b.from ?? '').localeCompare(a.from ?? ''));
  return latest?.city ?? homes.main;
}

/** The homes journeys started from, by city ID, where the dates alone would give another one. */
export type StartedFrom = {
  /** By the past trip's ID */
  trips: Record<string, number | undefined>;
  /** By the day the app was opened in the first city, for journeys counted by themselves */
  days: Record<Day, number | undefined>;
};

/** The home a journey started from: the one the phone noted, or else the one the dates give. */
export function startOf(homes: Homes, { trips, days }: StartedFrom, journey: string, month: Month | null): City {
  const id = trips[journey] ?? days[journey];
  return homesAt(homes, month).find((home) => home.id === id) ?? homeThen(homes, month);
}

/** The city miles and Home's routes start from. `mainCity` is the one for their main home, which they may have picked. */
export const mainCityOf = (homes: Homes, mainCity: City, home: City): City =>
  home.id === homes.main.id ? mainCity : mainCityNear(home);

export const isNearAny = (homes: City[], place: Point) =>
  homes.some((home) => milesBetween(home, place) <= MILES_AROUND_HOME);

/** For the globe: past homes, once each, leaving out any that is close to a home they have now. */
export function pastHomes(homes: Homes): City[] {
  const now = currentHomes(homes);
  const past = homes.others.filter(({ city, to }) => to !== null && !isNearAny(now, city));
  return [...new Map(past.map(({ city }) => [city.id, city])).values()];
}

/** The city with the most people in and around it within 50 miles, or home's own city if none is known. */
export function mainCityNear(home: City): City {
  let biggest = home;
  for (const city of citiesWithin(MILES_AROUND_HOME, home)) {
    if ((thousandsAround[city.id] ?? 0) > (thousandsAround[biggest.id] ?? 0)) biggest = city;
  }
  return biggest;
}
