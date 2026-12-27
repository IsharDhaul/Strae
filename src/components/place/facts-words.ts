// What the facts on a place page say. How far it is gets worked out here, on the phone, because the
// main city hints at where home is and never leaves it (PRD rule 20).

import { milesBetween } from '@/lib/cities';
import { MILES_AROUND_HOME } from '@/lib/home';
import type { BestMonths, City, PageSubject, PlacePage } from '@/lib/shapes';

/** Closer than this, people don't fly. */
const SHORTEST_FLIGHT_MILES = 200;
/** What a jet covers in an hour, counting the climb and the way down separately. */
const MILES_PER_HOUR = 500;
const HOURS_UP_AND_DOWN = 0.5;

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/**
 * "About 17 h in the air · 8,053 mi". An estimate from the distance: we have no flight schedules, so it
 * can't count stops. Null close to home, where nothing is counted, and for a country, which has no one point.
 */
export function distanceLine(from: City, what: PageSubject): string | null {
  if (what.kind === 'country') return null;
  const miles = milesBetween(from, what.kind === 'city' ? what.city : what.place);
  if (miles <= MILES_AROUND_HOME) return null;
  const distance = `${Math.round(miles).toLocaleString('en-US')} mi`;
  if (miles < SHORTEST_FLIGHT_MILES) return distance;
  return `About ${Math.round(miles / MILES_PER_HOUR + HOURS_UP_AND_DOWN)} h in the air · ${distance}`;
}

/** "October to April", "April and November". Months in a row are joined, across the new year too. */
export function monthsLine(months: number[]): string {
  const chosen = new Set(months);
  if (chosen.size === 12) return 'All year';
  const before = (month: number) => ((month + 10) % 12) + 1;
  const after = (month: number) => (month % 12) + 1;
  const runs = [...chosen]
    .filter((month) => !chosen.has(before(month)))
    .sort((a, b) => a - b)
    .map((first) => {
      let last = first;
      while (chosen.has(after(last))) last = after(last);
      if (first === last) return MONTHS[first - 1];
      return `${MONTHS[first - 1]} ${after(first) === last ? 'and' : 'to'} ${MONTHS[last - 1]}`;
    });
  return listed(runs);
}

export function bestMonthsLine({ months, why }: BestMonths): string {
  return `${monthsLine(months)}. ${why}`;
}

/** "412 clips · saved by 18,240 people" */
export function onStraeLine({ clipCount, savedCount }: PlacePage): string {
  const clips = clipCount > 0 && `${clipCount.toLocaleString('en-US')} ${clipCount === 1 ? 'clip' : 'clips'}`;
  const saved = savedCount > 0 && `saved by ${savedCount.toLocaleString('en-US')} ${savedCount === 1 ? 'person' : 'people'}`;
  const line = [clips, saved].filter(Boolean).join(' · ');
  return line === '' ? 'No clips or saves yet' : line.charAt(0).toUpperCase() + line.slice(1);
}

/** "Lisbon and Porto · 2023, 2025". Null when they have never been. */
export function visitsLine(visits: PlacePage['myVisits']): string | null {
  if (!visits || visits.cities.length === 0) return null;
  const cities = listed(visits.cities.map(({ name }) => name));
  return visits.years.length === 0 ? cities : `${cities} · ${visits.years.join(', ')}`;
}

function listed(items: string[]): string {
  if (items.length < 2) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}
