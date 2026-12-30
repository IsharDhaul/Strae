// What VoiceOver says for the globe. It is one element that reads the counts, and its places are
// in the Actions rotor (DESIGN.md section 10).

import type { City, GlobeCounts } from '@/lib/shapes';

import type { Mark } from './marks';

function count(number: number, one: string, many: string) {
  return `${number.toLocaleString('en-US')} ${number === 1 ? one : many}`;
}

export function describeGlobe(counts: GlobeCounts | null, pastHomes: { name: string }[] = []): string {
  const lived = pastHomes.map(({ name }) => `lived in ${name}`);
  if (!counts || counts.cities === 0) return ['Nowhere yet', ...lived].join(', ');
  return [
    count(counts.cities, 'city', 'cities'),
    count(counts.countries, 'country', 'countries'),
    // It can't be known for places added without dates.
    counts.daysAway === null ? 'days away not known' : count(counts.daysAway, 'day away', 'days away'),
    count(Math.round(counts.miles), 'mile', 'miles'),
    ...lived,
  ].join(', ');
}

export function placeActions(marks: Mark[]): { name: string; label: string; city: City }[] {
  return marks.flatMap(({ kind, city }) =>
    city ? [{ name: `city-${city.id}`, label: kind === 'ring' ? `${city.name}, want to go` : city.name, city }] : [],
  );
}
