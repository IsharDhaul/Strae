// What a trip's screens say about times, prices, hours and people.

import { counted, shortDates } from '@/components/trips/words';
import { localDay, today } from '@/lib/dates';
import type { ClockTime, Day, DayHours, Money, OpeningHours, Person, Place, Stop, Timestamp, Weekday } from '@/lib/shapes';

const WEEKDAYS: Weekday[] = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

const weekdayOf = (day: Day) => WEEKDAYS[(new Date(day).getUTCDay() + 6) % 7];
/** "Saturday" */
export const weekdayName = (day: Day) => weekdayOf(day).charAt(0).toUpperCase() + weekdayOf(day).slice(1);
/** "Sat" */
export const weekdayShort = (day: Day) => weekdayName(day).slice(0, 3);
/** "20 Dec" */
export const shortDay = (day: Day) => shortDates(day, day);

/** "8:30", as the mock writes it. */
export const clock = (time: ClockTime) => time.replace(/^0/, '');

export const firstName = ({ name, username }: Person) => name.trim().split(/\s+/)[0] || username;

const minutesOf = (time: ClockTime) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

/** "about 45 min", "about 1 h 30 min" */
export function stayLine({ startsAt, endsAt }: Stop): string {
  // Ending before it starts means after midnight.
  const minutes = (minutesOf(endsAt) - minutesOf(startsAt) + 24 * 60) % (24 * 60);
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return `about ${[hours > 0 && `${hours} h`, (rest > 0 || hours === 0) && `${rest} min`].filter(Boolean).join(' ')}`;
}

/** "$600", or "€9.50" when it isn't whole. */
export function moneyText({ amount, currency }: Money): string {
  return amount.toLocaleString('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  });
}

/** "849 m", then "2.4 km" */
export const distanceText = (meters: number) => (meters < 2000 ? `${Math.round(meters)} m` : `${(meters / 1000).toFixed(1)} km`);

// ---------- Opening hours ----------

export function hoursOn(hours: OpeningHours, day: Day): DayHours {
  const exception = hours.exceptions.find((other) => other.day === day);
  if (exception) return exception.hours;
  const date = day.slice(5);
  const season = hours.seasons.find(({ firstDay, lastDay }) =>
    // A season can run over New Year.
    firstDay <= lastDay ? firstDay <= date && date <= lastDay : date >= firstDay || date <= lastDay,
  );
  return (season?.weekly ?? hours.weekly)?.[weekdayOf(day)] ?? [];
}

/** "9:00 to 19:15" */
export function hoursLine(hours: OpeningHours | null, day: Day): string {
  if (hours === null) return 'Hours not confirmed';
  if (hours.always) return 'Always';
  const open = hoursOn(hours, day);
  if (open.length === 0) return `Closed on ${weekdayName(day)}`;
  return open.map(({ opens, closes }) => `${clock(opens)} to ${clock(closes)}`).join(', ');
}

export function fitsHours(hours: OpeningHours | null, day: Day, startsAt: ClockTime, endsAt: ClockTime): boolean {
  if (hours === null || hours.always) return true;
  return hoursOn(hours, day).some(({ opens, closes }) => opens <= startsAt && (closes < opens || endsAt <= closes));
}

// ---------- Bars and clubs ----------

/**
 * "18+" or "21+", after a bar's or club's name. Someone under 18 always gets it. From 18 it only shows
 * where the rule is higher, as 11.13 draws it.
 */
export const ageText = ({ minimumAge, isNameOnly }: Place): string | null =>
  minimumAge !== undefined && (isNameOnly || minimumAge > 18) ? `${minimumAge}+` : null;

/** The name as VoiceOver reads it: "Attaboy, 21+" */
export const spokenName = (place: Place) => [place.name, ageText(place)].filter(Boolean).join(', ');

// ---------- Why a stop is in the plan ----------

/** "A clip by @slowferry that Maya and Tess liked" */
export function fromLine({ clip, likedBy }: Stop['why'], myId: string | null): string | null {
  if (!clip) return null;
  const from = clip.by === null ? 'A clip by Strae' : `A clip by @${clip.by}`;
  if (likedBy.length === 0) return from;
  return `${from} that ${peopleNames(likedBy, myId)} liked`;
}

/** "Ana, Ben and you" */
export function peopleNames(people: Person[], myId: string | null): string {
  const others = people.filter(({ id }) => id !== myId).map(firstName);
  return listed(others.length < people.length ? [...others, 'you'] : others);
}

export function listed(names: string[]): string {
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** "3 yes, 1 no, on 20 Dec" */
export const voteLine = ({ yes, no, closedAt }: NonNullable<Stop['why']['vote']>) =>
  `${yes} yes, ${no} no, on ${shortDay(localDay(closedAt))}`;

export const likesLine = (count: number, city: string) =>
  count === 0 ? `No likes on ${city} clips yet` : `${counted(count, 'like')} on ${city} clips`;

// ---------- The saved copy ----------

function timeOf(timestamp: Timestamp): string {
  const date = new Date(timestamp);
  return `${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`;
}

/** "at 9:12", or "on 24 Dec" when that was another day. */
export function savedWhen(savedAt: Timestamp): string {
  const day = localDay(savedAt);
  return day === today() ? `at ${timeOf(savedAt)}` : `on ${shortDay(day)}`;
}
