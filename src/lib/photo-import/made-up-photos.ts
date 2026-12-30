// Made-up photos for the tests: where someone was, and on which days.

import type { Month } from '../shapes';
import { cityById, type City } from '../cities';
import { DAY_MS, HOUR_MS, type Photo } from './photo';

const named = (id: number): City => {
  const city = cityById(id);
  if (!city) throw new Error(`No city ${id} in the list`);
  return city;
};

/** GeoNames IDs. */
export const cities = {
  boston: named(4930956),
  newYork: named(5128581),
  chicago: named(4887398),
  london: named(2643743),
  paris: named(2988507),
  singapore: named(1880252),
  bangkok: named(1609350),
  tokyo: named(1850147),
  lisbon: named(2267057),
  montreal: named(6077243),
  washington: named(4140963),
};

/** Lincoln, New Hampshire: about 115 miles from Boston. */
export const whiteMountains = { latitude: 44.045, longitude: -71.67 };

type Point = { latitude: number; longitude: number };
type Visit = {
  at: Point;
  from: string;
  /** The last day. Left out, it is one day */
  to?: string;
  /** A day with photos, then this many without */
  every?: number;
  photos?: number;
};

/** Photos at midday there. A later visit takes over the days it covers, as being away does. */
export function photosOf(visits: Visit[]): Photo[] {
  const days = new Map<number, { at: Point; photos: number }>();
  for (const { at, from, to = from, every = 1, photos = 3 } of visits) {
    const [first, last] = [Date.parse(from), Date.parse(to)];
    for (let day = first; day <= last; day += DAY_MS) days.delete(day);
    for (let day = first; day <= last; day += every * DAY_MS) days.set(day, { at, photos });
  }
  return [...days]
    .sort(([a], [b]) => a - b)
    .flatMap(([day, { at, photos }]) =>
      Array.from({ length: photos }, (_, index) => ({
        id: `${new Date(day).toISOString().slice(0, 10)}-${index}`,
        takenAt: day + (12 - Math.round(at.longitude / 15) + index) * HOUR_MS,
        place: { latitude: at.latitude, longitude: at.longitude },
      })),
    );
}

export const lived = (city: City, from: Month | null, to: Month | null) => ({ city, from, to });
