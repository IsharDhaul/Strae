// Finds places someone may have lived, from regular photos over months. It only suggests: the person
// confirms, changes or removes each one. All of it stays on the phone (PRD rule 20).
//
// Each day goes to the area with the most photos, and each week to the area with the most days. A
// place lived in leads week after week. A holiday leads for a few weeks at most.

import { milesBetween, type City } from '../cities';
import { MILES_AROUND_HOME } from '../homes';
import type { Day, Month } from '../shapes';
import { DAY_MS, dayThere, isFromTheFuture, type NameCity, type Photo } from './photo';

export type LivedPlace = {
  city: City;
  from: Month;
  /** Null when it looks like they still live there */
  to: Month | null;
  /** `often`: they keep going back, which may be a second home or only somewhere they visit */
  why: 'lived' | 'often';
};

export type Lived = {
  places: LivedPlace[];
  /** When they seem to have moved to the home they have now. Null when nothing says they moved */
  since: Month | null;
};

/** About a university term, and longer than nearly any holiday. */
const LEAST = { weeks: 8, days: 60 };
/** A summer back with family doesn't end a stay. */
const LONGEST_BREAK_WEEKS = 16;
/** A stay has to lead at least this share of its weeks, or it is only repeated visits. */
const LEAST_SHARE = 0.25;
/** A short visit this long before moving in, or after moving out, is not part of living there. */
const VISIT = { apartWeeks: 4, weeks: 3 };
const STILL_THERE_DAYS = 60;
/** Shorter than this, someone was away for a while and didn't move house. */
const MOVED_AFTER_DAYS = 240;
/** Regular visits over the last year. */
const OFTEN = { months: 6, days: 12 };

type Stay = { first: number; last: number };
const dayNumber = (day: Day) => Date.parse(day) / DAY_MS;
const monthOf = (day: number): Month => new Date(day * DAY_MS).toISOString().slice(0, 7);
const weekOf = (day: number) => Math.floor((day + 3) / 7);

const nothing: Lived = { places: [], since: null };

export function findLived(photos: Photo[], main: City, nameCity: NameCity): Lived {
  const areaOfDay = areasByDay(photos, main, nameCity);
  if (areaOfDay.size === 0) return nothing;
  const days = [...areaOfDay].sort(([a], [b]) => a - b);
  const newest = days[days.length - 1][0];
  const weeksOf = leadingWeeks(days);

  const areas = [...new Set(areaOfDay.values())];
  const staysIn = (area: City) => findStays(area, weeksOf.get(area) ?? [], days);
  const here = areas.find(({ id }) => id === main.id);
  const mainDays = days.filter(([, area]) => area === here).map(([day]) => day);
  const mainWeeks = (here && weeksOf.get(here)) ?? [];

  const places: LivedPlace[] = [];
  let left: Stay | null = null;
  for (const area of areas) {
    if (area === here) continue;
    const stays = staysIn(area);
    for (const stay of stays) {
      // Someone who has just moved home was in the old place only weeks ago.
      const hasMovedOn = mainWeeks.filter((week) => week > weekOf(stay.last)).length >= VISIT.weeks;
      const isStill = newest - stay.last <= STILL_THERE_DAYS && !hasMovedOn;
      places.push({ city: area, from: monthOf(stay.first), to: isStill ? null : monthOf(stay.last), why: 'lived' });
      const isMove = !isStill && stay.last - stay.first >= MOVED_AFTER_DAYS;
      if (isMove && (left === null || stay.last > left.last)) left = stay;
    }
    if (stays.length > 0) continue;
    const lately = days.filter(([day, where]) => where === area && newest - day < 365).map(([day]) => day);
    if (lately.length >= OFTEN.days && new Set(lately.map(monthOf)).size >= OFTEN.months) {
      places.push({ city: area, from: monthOf(lately[0]), to: null, why: 'often' });
    }
  }
  places.sort((a, b) => a.from.localeCompare(b.from));
  return { places, since: left && here ? movedHere(left, staysIn(here), mainDays) : null };
}

/** Only when they never lived in the home they have now until about when they left the last one. */
function movedHere(left: Stay, stays: Stay[], mainDays: number[]): Month | null {
  const first = stays[0]?.first ?? mainDays.find((day) => day > left.last);
  if (first === undefined || first < left.last - STILL_THERE_DAYS) return null;
  return monthOf(first);
}

/** Cities within 50 miles of each other are one area, named after the one with the most days. */
function areasByDay(photos: Photo[], main: City, nameCity: NameCity): Map<number, City> {
  const counts = new Map<number, Map<number, number>>();
  const cities = new Map<number, City>([[main.id, main]]);
  for (const photo of photos) {
    if (!photo.place || isFromTheFuture(photo)) continue;
    const city = nameCity(photo.place);
    if (!city) continue;
    if (!cities.has(city.id)) cities.set(city.id, city);
    const day = dayNumber(dayThere(photo.takenAt, photo.place.longitude));
    const inDay = counts.get(day) ?? new Map<number, number>();
    inDay.set(city.id, (inDay.get(city.id) ?? 0) + 1);
    counts.set(day, inDay);
  }

  const daysIn = new Map<number, number>();
  for (const inDay of counts.values()) for (const id of inDay.keys()) daysIn.set(id, (daysIn.get(id) ?? 0) + 1);
  const areas: City[] = [main];
  const areaOf = new Map<number, City>([[main.id, main]]);
  for (const [id] of [...daysIn].sort((a, b) => b[1] - a[1])) {
    const city = cities.get(id);
    if (!city || areaOf.has(id)) continue;
    let area = areas.find((each) => milesBetween(each, city) <= MILES_AROUND_HOME);
    if (!area) {
      area = city;
      areas.push(area);
    }
    areaOf.set(id, area);
  }

  const areaOfDay = new Map<number, City>();
  for (const [day, inDay] of counts) {
    const byArea = new Map<City, number>();
    for (const [id, photosThere] of inDay) {
      const area = areaOf.get(id);
      if (area) byArea.set(area, (byArea.get(area) ?? 0) + photosThere);
    }
    areaOfDay.set(day, most(byArea));
  }
  return areaOfDay;
}

/** The weeks each area had more days in than any other. */
function leadingWeeks(days: [number, City][]): Map<City, number[]> {
  const weeks = new Map<number, Map<City, number>>();
  for (const [day, area] of days) {
    const week = weeks.get(weekOf(day)) ?? new Map<City, number>();
    week.set(area, (week.get(area) ?? 0) + 1);
    weeks.set(weekOf(day), week);
  }
  const leading = new Map<City, number[]>();
  for (const [week, inWeek] of weeks) {
    const area = most(inWeek);
    leading.set(area, [...(leading.get(area) ?? []), week]);
  }
  return leading;
}

/** `weeks` are in order. */
function findStays(area: City, weeks: number[], days: [number, City][]): Stay[] {
  return splitAt(weeks, LONGEST_BREAK_WEEKS).flatMap((run) => {
    const kept = withoutVisits(run);
    const [firstWeek, lastWeek] = [kept[0], kept[kept.length - 1]];
    if (kept.length < LEAST.weeks || kept.length < (lastWeek - firstWeek + 1) * LEAST_SHARE) return [];
    const during = days.filter(([day]) => weekOf(day) >= firstWeek && weekOf(day) <= lastWeek);
    const there = during.filter(([, where]) => where === area).map(([day]) => day);
    const stay = { first: there[0], last: there[there.length - 1] };
    if (stay.last - stay.first < LEAST.days) return [];
    const counts = new Map<City, number>();
    for (const [, where] of during) counts.set(where, (counts.get(where) ?? 0) + 1);
    return most(counts) === area ? [stay] : [];
  });
}

function withoutVisits(run: number[]): number[] {
  const parts = splitAt(run, VISIT.apartWeeks);
  while (parts.length > 1 && parts[0].length < VISIT.weeks) parts.shift();
  while (parts.length > 1 && parts[parts.length - 1].length < VISIT.weeks) parts.pop();
  return parts.flat();
}

/** Breaks a list of weeks wherever more than this many go by. */
function splitAt(weeks: number[], apart: number): number[][] {
  const parts: number[][] = [];
  weeks.forEach((week, index) => {
    if (index === 0 || week - weeks[index - 1] > apart) parts.push([week]);
    else parts[parts.length - 1].push(week);
  });
  return parts;
}

function most<Key>(counts: Map<Key, number>): Key {
  return [...counts].reduce((best, each) => (each[1] > best[1] ? each : best))[0];
}
