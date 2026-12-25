// Helpers for sample data. Everything in this folder is made up, says "Sample" where a person
// would read it, and is deleted once every file in src/lib/data/ is real (B10).

import { DataError, type Day, type Month, type Page, type Timestamp } from '../shapes';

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

let lastId = 0;
export function newId(kind: string): string {
  lastId += 1;
  return `sample-${kind}-new-${lastId}`;
}
