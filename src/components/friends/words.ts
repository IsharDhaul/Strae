// The words Friends, Find friends and a friend's page write.

import { counted, joined } from '@/components/trips/words';
import type { Friend, Person } from '@/lib/shapes';

export const firstName = ({ name, username }: Person) => name.trim().split(/\s+/)[0] || `@${username}`;

/** "Knows Maya and Tess", from the friends the two have in common. Null with none. */
export function knowsLine(knows: Person[]): string | null {
  const names = knows.map(firstName);
  if (names.length === 0) return null;
  if (names.length <= 2) return `Knows ${names.join(' and ')}`;
  const others = names.length - 2;
  return `Knows ${names[0]}, ${names[1]} and ${counted(others, 'other')}`;
}

/** "31 cities · 12 countries", the two numbers the boards are built on. */
export const countsLine = ({ counts }: Friend) =>
  counts === null ? 'Globe is private' : joined(counted(counts.cities, 'city', 'cities'), counted(counts.countries, 'country', 'countries'));

/** "Tess’s" */
export const possessive = (name: string) => `${name}’s`;
