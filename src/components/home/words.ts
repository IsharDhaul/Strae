// The words and dates Home writes.

import { counted, countdownTo, monthTitle } from '@/components/trips/words';
import { today } from '@/lib/dates';
import type { Day, InvitePreview, Month, TransportMode, TripSummary } from '@/lib/shapes';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/** "19 November", with the year when it isn't this one */
export function dayAndMonth(day: Day): string {
  const [year, month, date] = day.split('-').map(Number);
  const words = `${date} ${MONTHS[month - 1]}`;
  return day.slice(0, 4) === today().slice(0, 4) ? words : `${words} ${year}`;
}

export const whenOf = (month: Month | null) => (month === null ? null : monthTitle(month));

/** "3 days in April 2025", with either half missing when it isn't known */
export function stayLine(days: number | null, month: Month | null): string | null {
  const stay = days === null ? null : counted(days, 'day');
  const when = whenOf(month);
  if (stay && when) return `${stay} in ${when}`;
  return stay ?? when;
}

/** "Venice in 51 days" */
export function nextTripTitle({ destination, startsOn, endsOn, phase }: TripSummary): string {
  if (startsOn === null) return destination.name;
  const left = countdownTo(startsOn, endsOn ?? undefined);
  if (left === 'Ended') return `${destination.name}, ended`;
  if (phase === 'under-way') return `${destination.name} now`;
  if (left === 'Today') return `${destination.name} today`;
  return left === 'Now' ? `${destination.name} now` : `${destination.name} in ${left}`;
}

export function nextTripLine({ openVotes, members, startsOn }: TripSummary): string {
  if (openVotes > 0) return openVotes === 1 ? 'One vote is open' : `${openVotes} votes are open`;
  if (startsOn === null) return 'No dates yet';
  return members.length > 1 ? `${members.length} going` : 'Just you';
}

/** "Venice, 12 to 14 February" */
export function inviteTitle({ destination, startsOn, endsOn }: InvitePreview): string {
  if (startsOn === null || endsOn === null) return `${destination.name}, no dates yet`;
  const [from, to] = [dayAndMonth(startsOn), dayAndMonth(endsOn)];
  if (from === to) return `${destination.name}, ${to}`;
  const sameMonth = startsOn.slice(0, 7) === endsOn.slice(0, 7);
  return `${destination.name}, ${sameMonth ? Number(startsOn.slice(8)) : from} to ${to}`;
}

const modeWords: Record<TransportMode, string> = {
  walk: 'on foot',
  transit: 'by public transport',
  train: 'by train',
  bus: 'by bus',
  car: 'by car',
  boat: 'by boat',
  plane: 'by plane',
};

export const byMode = (mode: TransportMode | null) => (mode === null ? null : modeWords[mode]);

