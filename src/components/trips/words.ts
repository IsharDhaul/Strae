// Dates and counts as the Trips screens write them. Days are plain "2027-02-12" strings, so all of
// this counts in UTC, where no clock change can move a day.

import { today } from '@/lib/dates';
import type { City, CityOrPlace, Day, Month, Person, TripSummary, WantToGo } from '@/lib/shapes';

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/** A trip holds this many people at most. */
const MOST_MEMBERS = 12;

export const weekdayLetters = WEEKDAYS.map((name) => name[0]);

/** 0 is Monday. */
export function weekdayOf(day: Day): number {
  return (new Date(day).getUTCDay() + 6) % 7;
}

const dateOf = (day: Day) => Number(day.slice(8));
export const monthName = (day: Day | Month) => MONTHS[Number(day.slice(5, 7)) - 1];
const shortMonth = (day: Day | Month) => monthName(day).slice(0, 3);
const shortWeekday = (day: Day) => WEEKDAYS[weekdayOf(day)].slice(0, 3);

export const monthOf = (day: Day): Month => day.slice(0, 7);

export function monthAfter(month: Month, count: number): Month {
  const date = new Date(`${month}-01`);
  date.setUTCMonth(date.getUTCMonth() + count);
  return date.toISOString().slice(0, 7);
}

/** "February 2027" */
export const monthTitle = (month: Month) => `${monthName(month)} ${month.slice(0, 4)}`;

/** "April", with its year only when that is not the year above it. */
export const laterMonthTitle = (month: Month, above: Month) =>
  month.slice(0, 4) === above.slice(0, 4) ? monthName(month) : monthTitle(month);

/** "Friday 12 February", for VoiceOver. */
export const spokenDay = (day: Day) => `${WEEKDAYS[weekdayOf(day)]} ${dateOf(day)} ${monthName(day)}`;

/** "Fri 12 to Sun 14 Feb" */
export function fullDates(startsOn: Day, endsOn: Day): string {
  const end = `${shortWeekday(endsOn)} ${dateOf(endsOn)} ${shortMonth(endsOn)}`;
  if (startsOn === endsOn) return end;
  const start = `${shortWeekday(startsOn)} ${dateOf(startsOn)}`;
  return monthOf(startsOn) === monthOf(endsOn) ? `${start} to ${end}` : `${start} ${shortMonth(startsOn)} to ${end}`;
}

/** "Fri 12 to Sun 14 Feb 2021". The year is left out when it is this one. */
export function datesWithYear(startsOn: Day, endsOn: Day): string {
  const year = endsOn.slice(0, 4);
  const dates = fullDates(startsOn, endsOn);
  return year === today().slice(0, 4) ? dates : `${dates} ${year}`;
}

/** "2 to 6 Apr" */
export function shortDates(startsOn: Day, endsOn: Day): string {
  const end = `${dateOf(endsOn)} ${shortMonth(endsOn)}`;
  if (startsOn === endsOn) return end;
  return monthOf(startsOn) === monthOf(endsOn)
    ? `${dateOf(startsOn)} to ${end}`
    : `${dateOf(startsOn)} ${shortMonth(startsOn)} to ${end}`;
}

/** "Fri 12 to Sun 14", under a month that is already named. */
export function datesInMonth(startsOn: Day, endsOn: Day): string {
  if (monthOf(startsOn) !== monthOf(endsOn)) return fullDates(startsOn, endsOn);
  const start = `${shortWeekday(startsOn)} ${dateOf(startsOn)}`;
  return startsOn === endsOn ? start : `${start} to ${shortWeekday(endsOn)} ${dateOf(endsOn)}`;
}

/** "51 days" */
export function countdownTo(startsOn: Day, endsOn?: Day): string {
  if (endsOn !== undefined && endsOn < today()) return 'Ended';
  const days = Math.round((Date.parse(startsOn) - Date.parse(today())) / DAY_MS);
  if (days < 0) return 'Now';
  return days === 0 ? 'Today' : counted(days, 'day');
}

export const counted = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/** The mock's small dot between two facts. */
export const joined = (...facts: (string | null)[]) => facts.filter((fact) => fact !== null).join(' · ');

export function goingLine({ startsOn, endsOn, members }: TripSummary): string {
  const isAlone = members.length < 2;
  if (startsOn === null || endsOn === null) return joined(isAlone ? 'Just you' : `${members.length} going`, 'no dates yet');
  return joined(shortDates(startsOn, endsOn), isAlone ? 'just you' : `${members.length} going`);
}

/** "Apr 2025 · 9 days". Either can be unknown for a trip added by hand. */
export function pastLine(month: Month | null, days: number | null): string | undefined {
  const line = joined(month && `${shortMonth(month)} ${month.slice(0, 4)}`, days === null ? null : counted(days, 'day'));
  return line === '' ? undefined : line;
}

export function whoLine(members: number): string {
  const left = MOST_MEMBERS - members;
  const going = members < 2 ? 'Just you' : `${members} going`;
  return left > 0 ? `${going}. Invite up to ${left} more` : going;
}

export function likedLine(count: number, city: City): string {
  if (count === 0) return `You haven’t liked any ${city.name} clips yet. Strae plans from the clips you like.`;
  const places = count === 1 ? 'in it' : 'in them';
  return `You’ve liked ${count} ${city.name} ${count === 1 ? 'clip' : 'clips'}. Strae can turn the places ${places} into days.`;
}

export function initials({ name, username }: Person): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return username.slice(0, 2).toUpperCase();
  const last = words.length > 1 ? words[words.length - 1] : '';
  return `${words[0].charAt(0)}${last.charAt(0)}`.toUpperCase();
}

export const nameOf = (what: CityOrPlace) => (what.kind === 'city' ? what.city.name : what.place.name);
export const cityOf = (what: CityOrPlace) => (what.kind === 'city' ? what.city : what.place.city);
export const photoOf = (what: CityOrPlace) => (what.kind === 'city' ? what.city.photo : what.place.photo);

/** "Morocco · From a clip by @off.season" */
export function wantLine({ what, why }: WantToGo, hasDraft: boolean): string {
  const where = what.kind === 'city' ? what.city.country : what.place.city.name;
  return joined(where, hasDraft ? 'Draft trip' : reasonLine(why));
}

function reasonLine(why: WantToGo['why']): string {
  switch (why.kind) {
    case 'clip':
      return why.clip.by === null ? 'From a clip by Strae' : `From a clip by @${why.clip.by}`;
    case 'friend':
      return `${why.friend ? why.friend.name.split(' ')[0] : 'Someone who left'} has been`;
    case 'search':
      return 'Saved from Search';
  }
}
