// Days as people see them, worked out from the exact moments the server stores.
import type { Day, Timestamp } from './shapes';

const DAY_MS = 24 * 60 * 60 * 1000;

/** The day it is on this phone. */
export function today(): Day {
  return localDay(new Date().toISOString());
}

/** Every day of a trip, first and last included. */
export function daysOf(startsOn: Day, endsOn: Day): Day[] {
  const first = Date.parse(startsOn);
  const count = Math.round((Date.parse(endsOn) - first) / DAY_MS) + 1;
  return Array.from({ length: count }, (_, index) => new Date(first + index * DAY_MS).toISOString().slice(0, 10));
}

/** The day it was on this phone. */
export function localDay(timestamp: Timestamp): Day {
  const date = new Date(timestamp);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${String(date.getDate()).padStart(2, '0')}`;
}
