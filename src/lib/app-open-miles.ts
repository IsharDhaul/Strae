// Miles from the cities the app was opened in. A past trip or a Strae trip may cover the same journey,
// so a leg counts only when no trip could have counted it already: too few miles, never the same twice.
// It is worked out each time, so adding, changing or removing a trip later needs nothing more.

import { localDay } from './dates';
import type { City, Day, MainCityLeg, MilesLeg, Timestamp } from './shapes';

/** Oldest first. `miles` is null when they came from their main city. */
export type AppOpenVisit = { city: City; miles: number | null; openedAt: Timestamp };

/** A trip that counts for miles. Only one planned in Strae has dates. */
export type CountedTrip = {
  cityIds: number[];
  /** `2026-09` */
  month: string | null;
  days: number | null;
  startsOn: Day | null;
  endsOn: Day | null;
};

export function appOpenLegs(
  visits: AppOpenVisit[],
  trips: CountedTrip[],
  isHomeAgain: boolean,
): { legs: MilesLeg[]; mainCityLegs: MainCityLeg[] } {
  const legs: MilesLeg[] = [];
  const mainCityLegs: MainCityLeg[] = [];
  let startedOn: Day | null = null;
  visits.forEach((visit, index) => {
    const { city, miles } = visit;
    const loggedOn = localDay(visit.openedAt);
    if (miles === null || startedOn === null) startedOn = loggedOn;
    const journey = { journey: startedOn, month: loggedOn.slice(0, 7) };
    const before = visits[index - 1];
    const isCovered = trips.some((trip) => isPartOf(visit, trip));
    if (miles === null) {
      if (!isCovered) mainCityLegs.push({ direction: 'out', city, mode: null, loggedOn, ...journey });
    } else if (before && !isCovered && !trips.some((trip) => isPartOf(before, trip) || isBetween(before, visit, trip))) {
      legs.push({ from: before.city, to: city, miles, mode: null, loggedOn });
    }
    const after = visits[index + 1];
    const wentHome = after ? after.miles === null : isHomeAgain;
    if (wentHome && !isCovered) mainCityLegs.push({ direction: 'back', city, mode: null, loggedOn, ...journey });
  });
  return { legs, mainCityLegs };
}

function isPartOf(visit: AppOpenVisit, trip: CountedTrip): boolean {
  const day = localDay(visit.openedAt);
  if (trip.startsOn !== null && trip.endsOn !== null) return trip.startsOn <= day && day <= trip.endsOn;
  if (!trip.cityIds.includes(visit.city.id)) return false;
  if (trip.month === null) return true;
  // Only the month it started is known, so it may have run into the ones after it.
  const later = monthNumber(day) - monthNumber(trip.month);
  return later >= 0 && later <= Math.ceil((trip.days ?? 31) / 28);
}

/** A Strae trip taken after one city and before the next. */
function isBetween(before: AppOpenVisit, visit: AppOpenVisit, { startsOn, endsOn }: CountedTrip): boolean {
  return (
    startsOn !== null && endsOn !== null && localDay(before.openedAt) <= endsOn && startsOn <= localDay(visit.openedAt)
  );
}

function monthNumber(day: string): number {
  return Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7));
}
