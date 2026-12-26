// Helpers for sample data. Everything in this folder is made up, says "Sample" where a person
// would read it, and is deleted once every file in src/lib/data/ is real (B10).

import { DataError, type Day, type Month, type Page, type Photo, type RouteLine, type Timestamp } from '../shapes';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Answers after a short wait, as a server would, so loading states get seen. */
export function respond<T>(value: T): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), 250));
}

export function found<T>(value: T | undefined): T {
  if (value === undefined) throw new DataError('not-found');
  return value;
}

export function onePage<T>(items: T[]): Page<T> {
  return { items, nextCursor: null };
}

/** Counted from today, so the next sample trip is always still ahead. */
export function dayFromNow(days: number): Day {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${String(date.getDate()).padStart(2, '0')}`;
}

export function monthsAgo(months: number): Month {
  const date = new Date();
  date.setDate(1);
  date.setMonth(date.getMonth() - months);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function hoursFromNow(hours: number): Timestamp {
  return new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();
}

export function daysBetween(start: Day, end: Day): number {
  return Math.round((Date.parse(end) - Date.parse(start)) / DAY_MS) + 1;
}

/** A stand-in picture of nothing in particular, the same one every time for the same name. */
export function samplePhoto(name: string): Photo {
  return { url: `https://picsum.photos/seed/strae-${name}/800/600`, credit: 'Sample photo' };
}

/** Encodes [latitude, longitude] points the way maps and the tables do (an encoded polyline). */
export function sampleLine(points: [number, number][]): RouteLine {
  let line = '';
  let last: [number, number] = [0, 0];
  for (const point of points) {
    const now: [number, number] = [Math.round(point[0] * 1e5), Math.round(point[1] * 1e5)];
    for (const change of [now[0] - last[0], now[1] - last[1]]) {
      let left = change < 0 ? ~(change << 1) : change << 1;
      while (left >= 0x20) {
        line += String.fromCharCode((0x20 | (left & 0x1f)) + 63);
        left >>= 5;
      }
      line += String.fromCharCode(left + 63);
    }
    last = now;
  }
  return line;
}

let lastId = 0;
export function newId(kind: string): string {
  lastId += 1;
  return `sample-${kind}-new-${lastId}`;
}
