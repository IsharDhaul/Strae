import { DataError, type Clip, type FailureReason, type Month, type Person, type Place, type PlaceKind } from '@/lib/shapes';

/** Exact up to ten thousand, then "12.6K". */
export function countParts(count: number): { number: string; unit: string } {
  if (count < 10_000) return { number: count.toLocaleString('en-US'), unit: '' };
  const [size, unit] = count < 999_950 ? [1_000, 'K'] : [1_000_000, 'M'];
  return { number: (count / size).toFixed(1).replace(/\.0$/, ''), unit };
}

export function formatCount(count: number): string {
  const { number, unit } = countParts(count);
  return number + unit;
}

/** "0:04" */
export function formatSecond(second: number): string {
  const whole = Math.floor(second);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

export function initialsOf({ name, username }: Person): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? words[0][0] + words[words.length - 1][0] : (words[0] ?? username).slice(0, 2);
  return letters.toUpperCase();
}

/** "Dorsoduro, Venice", from the first place the clip shows. */
export function locationOf({ places, city }: Clip): string {
  const neighborhood = places[0]?.place.neighborhood;
  return neighborhood ? `${neighborhood}, ${city.name}` : city.name;
}

const kindWords: Record<PlaceKind, string> = {
  food: 'Food',
  cafe: 'Café',
  nightlife: 'Nightlife',
  sight: 'Sight',
  worship: 'Place of worship',
  culture: 'Culture',
  show: 'Show',
  outdoors: 'Outdoors',
  fun: 'Something fun',
  shopping: 'Shopping',
};

export function describe({ description, kind }: Place): string {
  return description ?? kindWords[kind];
}

/** "March", or "March 2025" when it was another year. */
export function sinceMonth(month: Month): string {
  const [year, number] = month.split('-').map(Number);
  const sameYear = year === new Date().getFullYear();
  return new Date(year, number - 1).toLocaleDateString('en-US', { month: 'long', year: sameYear ? undefined : 'numeric' });
}

export function reasonOf(error: unknown): FailureReason {
  // Anything else is a bug, so it stays visible in the console.
  if (!(error instanceof DataError)) console.error(error);
  return error instanceof DataError ? error.reason : 'failed';
}

/** Says what didn't happen, and why when that helps. `action` finishes "Sign in to …". */
export function failureWords(error: unknown, action: string, didNot: string): string {
  switch (reasonOf(error)) {
    case 'signed-out':
      return `Sign in to ${action}`;
    case 'offline':
      return `You’re offline. ${didNot}`;
    default:
      return didNot;
  }
}
