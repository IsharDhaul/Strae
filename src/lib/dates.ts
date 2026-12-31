// Days as people see them, worked out from the exact moments the server stores.
import type { Day, Timestamp } from './shapes';

const DAY_MS = 24 * 60 * 60 * 1000;

/** The day it is on this phone. */
export function today(): Day {
  return localDay(new Date().toISOString());
}

/**
 * A trip counts as over once its last day is before this one. `add_finished_trips` in the database
 * uses the same line, so a trip is always either ahead or on the globe, and never missing from both.
 */
export function stillAheadFrom(): Day {
  // The day in the last time zone on Earth to reach midnight.
  return new Date(Date.now() - DAY_MS / 2).toISOString().slice(0, 10);
}

/**
 * Whether a trip being added now is already over. Earlier than `stillAheadFrom`, because the database
 * never puts a trip on the globe of someone who joined it after its last day, and it counts that in UTC.
 */
export function isAlreadyOver(endsOn: Day): boolean {
  return endsOn < today() || endsOn < new Date().toISOString().slice(0, 10);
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
