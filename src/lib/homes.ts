// Where someone lived, and when: which home a trip starts from, and what is too close to one to count.
// Only works things out. `home.ts` keeps the answers, on this phone only (PRD rule 20).

import { citiesWithin, milesBetween, type City } from './cities';
import metros from './cities/metros.json' with { type: 'json' };
import type { Month } from './shapes';

/** Nothing this close to home is counted or shown (PRD rule 20). */
export const MILES_AROUND_HOME = 50;

const thousandsAround: Record<string, number | undefined> = metros;

type Point = { latitude: number; longitude: number };

/** Months are rough and both count in full. No `from` is always, and no `to` is still. */
export type OtherHome = { city: City; from: Month | null; to: Month | null };

export type Homes = {
  /** Where they live now */
  main: City;
  /** When they moved there. Null is always, so visits there while living elsewhere are not trips */
  since: Month | null;
  /** Past homes, and a second one they have now */
  others: OtherHome[];
};

const covers = ({ from, to }: OtherHome, month: Month) => (from === null || from <= month) && (to === null || month <= to);

/** The homes they have now. */
export function currentHomes({ main, others }: Homes): City[] {
  return [main, ...others.filter(({ to }) => to === null).map(({ city }) => city)];
}

/** Every home they had in a month. No month is now. */
export function homesAt(homes: Homes, month: Month | null): City[] {
  if (month === null) return currentHomes(homes);
  const others = homes.others.filter((home) => covers(home, month)).map(({ city }) => city);
  // With nothing known for that month, the home they have now is the best guess.
  return homes.since === null || homes.since <= month || others.length === 0 ? [homes.main, ...others] : others;
}

/**
 * The home a trip in that month started from, when only the month is known. Someone living abroad for
 * a while started there, even though their usual home was still theirs.
 */
export function homeThen(homes: Homes, month: Month | null): City {
  if (month === null) return homes.main;
  const past = homes.others
    .filter((home) => home.to !== null && covers(home, month))
    .sort((a, b) => (b.from ?? '').localeCompare(a.from ?? ''));
  return past[0]?.city ?? homesAt(homes, month)[0];
}

/** The city miles and Home's routes start from in that month. `mainCity` is the one for now, which they may have picked. */
export function mainCityThen(homes: Homes, mainCity: City, month: Month | null): City {
  const home = homeThen(homes, month);
  return home.id === homes.main.id ? mainCity : mainCityNear(home);
}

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
