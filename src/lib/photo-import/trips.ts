// Turns photos into trips, on the phone. Only a photo's date and place are used, and the exact days
// stay in memory here: `toSend` is all that may leave the phone (PRD rules 16 and 20).
//
// A run is photos taken away from every home they had then. It ends at the first photo near one of
// them, or when nothing was photographed for a few days. A run far enough, or long enough, is a trip.
// One that only just misses is kept as a near miss, unticked, and a day out nearby is daily life.

import { milesBetween, type City } from '../cities';
import { daysOf } from '../dates';
import { homesAt, homeThen, MILES_AROUND_HOME, type Homes } from '../homes';
import type { Day, NewPastTrip } from '../shapes';
import { DAY_MS, dayThere, isFromTheFuture, type NameCity, type Photo } from './photo';

type TripDay = {
  day: Day;
  /** Where most of the day's photos were taken. Null out at sea or in the wild */
  city: City | null;
  photos: number;
  /** A photo from that day, for the trip's picture */
  cover: string;
};

/** `no-night`: far away, but photos on one day only. `close`: a night or two, not far from home. */
export type NearMiss = 'no-night' | 'close';

export type FoundTrip = {
  id: string;
  /** The home it started from. Never sent anywhere */
  from: City;
  /** Only days with photos, in order */
  days: TripDay[];
  /** Ticked in the review. Only these are kept */
  isOn: boolean;
  /** Why it starts unticked, or null for a trip */
  nearMiss: NearMiss | null;
  /** No photo from home sits between this trip and the one before, so they may be one trip */
  followsGap: boolean;
};

export type Stop = { city: City; days: number };

/** This long without a photo ends a trip. */
const GAP_MS = 3 * DAY_MS;
/** Trips further apart than this are never offered as one. */
const MERGE_WITHIN_DAYS = 7;
const LAYOVER_PHOTOS = 5;
/** Another country, or this far from the home it started from, needs only one night. */
const FAR_MILES = 150;
const NIGHTS = { far: 1, close: 3 };
/** A home seen in photos this recently is where the trip started. Older than that, the dates decide. */
const SEEN_WITHIN_MS = 14 * DAY_MS;
/** The database takes no more than this. */
const LIMITS = { stops: 60, name: 80 };

export type Found = {
  /** Oldest first, near misses too */
  trips: FoundTrip[];
  skipped: { nearHome: number; withoutPlace: number };
};

/** `photos` are oldest first. */
export function findTrips(photos: Photo[], homes: Homes, nameCity: NameCity): Found {
  const trips: FoundTrip[] = [];
  const skipped = { nearHome: 0, withoutPlace: 0 };
  let open = new Map<Day, Map<number, { city: City | null; photos: number; cover: string }>>();
  let last = 0;
  let followsGap = false;
  let seen: { home: City; at: number } | null = null;
  let startedFrom: City = homes.main;

  const homesIn = new Map<string, City[]>();
  const homesOn = (day: Day) => {
    const month = day.slice(0, 7);
    const known = homesIn.get(month) ?? homesAt(homes, month);
    homesIn.set(month, known);
    return known;
  };

  const close = () => {
    const days = [...open].map(([day, cities]): TripDay => {
      const inOrder = [...cities.values()].sort((a, b) => b.photos - a.photos);
      const main = inOrder.find(({ city }) => city !== null) ?? inOrder[0];
      return {
        day,
        city: main.city,
        cover: main.cover,
        photos: inOrder.reduce((sum, { photos }) => sum + photos, 0),
      };
    });
    open = new Map();
    if (!days.some(({ city }) => city !== null)) return;
    // Next door time zones can put two photos in the wrong order.
    days.sort((a, b) => a.day.localeCompare(b.day));
    const verdict = judge(days, startedFrom);
    if (verdict === 'daily-life') return;
    trips.push({
      id: `found-${trips.length + 1}`,
      from: startedFrom,
      days,
      isOn: verdict === 'trip',
      nearMiss: verdict === 'trip' ? null : verdict,
      followsGap,
    });
  };

  for (const photo of photos) {
    const { id, takenAt, place } = photo;
    if (!place) {
      skipped.withoutPlace += 1;
      continue;
    }
    if (isFromTheFuture(photo)) continue;
    const day = dayThere(takenAt, place.longitude);
    const then = homesOn(day);
    const at = then.find((home) => milesBetween(place, home) <= MILES_AROUND_HOME);
    if (at) {
      skipped.nearHome += 1;
      close();
      followsGap = false;
      seen = { home: at, at: takenAt };
      continue;
    }
    const city = nameCity(place);
    // Just outside the circle, but named after a city inside it.
    if (city && then.some((home) => milesBetween(city, home) <= MILES_AROUND_HOME)) {
      skipped.nearHome += 1;
      continue;
    }
    if (open.size > 0 && takenAt - last > GAP_MS) {
      close();
      followsGap = true;
    }
    if (open.size === 0) {
      const isRecent = seen !== null && takenAt - seen.at <= SEEN_WITHIN_MS;
      const home = seen?.home;
      startedFrom = isRecent && home && then.includes(home) ? home : homeThen(homes, day.slice(0, 7));
    }
    last = takenAt;
    const cities = open.get(day) ?? new Map<number, { city: City | null; photos: number; cover: string }>();
    const spot = cities.get(city?.id ?? 0) ?? { city, photos: 0, cover: id };
    spot.photos += 1;
    cities.set(city?.id ?? 0, spot);
    open.set(day, cities);
  }
  close();
  return { trips, skipped };
}

/** `days` are in order. Photos on two different days are a night away. */
function judge(days: TripDay[], from: City): 'trip' | NearMiss | 'daily-life' {
  const nights = daysOf(days[0].day, days[days.length - 1].day).length - 1;
  const isFar = days.some(
    ({ city }) => city && (city.countryCode !== from.countryCode || milesBetween(city, from) >= FAR_MILES),
  );
  if (nights >= (isFar ? NIGHTS.far : NIGHTS.close)) return 'trip';
  if (isFar) return 'no-night';
  return nights > 0 ? 'close' : 'daily-life';
}

/** How far its farthest city is from the home it started from. */
export function milesAway(trip: FoundTrip): number {
  return Math.round(Math.max(...stopsOf(trip).map(({ city }) => milesBetween(city, trip.from))));
}

/** Its cities in the order they were reached. A day with no photos counts for the city before it. */
export function stopsOf({ days }: FoundTrip): Stop[] {
  const stops = new Map<number, Stop>();
  let city = days.find((day) => day.city !== null)?.city ?? null;
  days.forEach((day, index) => {
    city = day.city ?? city;
    if (!city) return;
    const next = days[index + 1]?.day;
    const length = next ? daysOf(day.day, next).length - 1 : 1;
    const stop = stops.get(city.id) ?? { city, days: 0 };
    stop.days += length;
    stops.set(city.id, stop);
  });
  return [...stops.values()];
}

export const firstDay = (trip: FoundTrip) => trip.days[0].day;
export const lastDay = (trip: FoundTrip) => trip.days[trip.days.length - 1].day;
export const lengthOf = (trip: FoundTrip) => daysOf(firstDay(trip), lastDay(trip)).length;
export const photosOf = (trip: FoundTrip) => trip.days.reduce((sum, { photos }) => sum + photos, 0);
export const coverOf = (trip: FoundTrip) => trip.days.reduce((a, b) => (b.photos > a.photos ? b : a)).cover;

export function nameOf(trip: FoundTrip): string {
  const stops = stopsOf(trip);
  const [first, last] = [stops[0].city.name, stops[stops.length - 1].city.name];
  return stops.length === 1 ? first : `${first} to ${last}`;
}

export function countsOf(trips: FoundTrip[]) {
  const cities = new Map(trips.flatMap((trip) => stopsOf(trip).map(({ city }) => [city.id, city.countryCode])));
  return {
    cities: cities.size,
    countries: new Set(cities.values()).size,
    daysAway: trips.reduce((sum, trip) => sum + lengthOf(trip), 0),
  };
}

export type Doubt =
  | { kind: 'near-miss'; why: NearMiss; isLayover: boolean }
  | { kind: 'one-trip'; with: FoundTrip; daysApart: number };

/** Why a trip may need a look, or null. `trips` are oldest first. */
export function doubtAbout(trip: FoundTrip, trips: FoundTrip[]): Doubt | null {
  if (trip.nearMiss && !trip.isOn) {
    return { kind: 'near-miss', why: trip.nearMiss, isLayover: trip.nearMiss === 'no-night' && photosOf(trip) <= LAYOVER_PHOTOS };
  }
  const before = trips[trips.indexOf(trip) - 1];
  if (!before || !trip.followsGap) return null;
  const daysApart = daysOf(lastDay(before), firstDay(trip)).length - 1;
  return daysApart <= MERGE_WITHIN_DAYS ? { kind: 'one-trip', with: before, daysApart } : null;
}

/** Merges a trip into the one before it. */
export function merge(trips: FoundTrip[], before: FoundTrip, after: FoundTrip): FoundTrip[] {
  const days = new Map(before.days.map((day) => [day.day, day]));
  for (const day of after.days) {
    const same = days.get(day.day);
    days.set(day.day, same ? { ...(day.photos > same.photos ? day : same), photos: day.photos + same.photos } : day);
  }
  const joined = { ...before, days: [...days.values()], isOn: true, nearMiss: null };
  return trips.flatMap((trip) => (trip === before ? [joined] : trip === after ? [] : [trip]));
}

/** Puts one of its cities right, on every day spent there. */
export function renameStop(trips: FoundTrip[], trip: FoundTrip, from: City, to: City): FoundTrip[] {
  const days = trip.days.map((day) => (day.city?.id === from.id ? { ...day, city: to } : day));
  return trips.map((each) => (each === trip ? { ...trip, days } : each));
}

/** The second trip starts on `day`, which has to be one of its days with photos, and not the first. */
export function split(trips: FoundTrip[], trip: FoundTrip, day: Day): FoundTrip[] {
  const parts = [trip.days.filter((each) => each.day < day), trip.days.filter((each) => each.day >= day)];
  // A part with no city in it could not be named.
  if (!parts.every((days) => days.some(({ city }) => city !== null))) return trips;
  const [first, second] = parts;
  return trips.flatMap((each) =>
    each === trip
      ? [
          { ...trip, days: first },
          // They just said these are two trips, so nothing asks whether they are one.
          { ...trip, id: `${trip.id}-${day}`, days: second, followsGap: false },
        ]
      : [each],
  );
}

/** The days a trip can be split at. */
export function splitDays(trip: FoundTrip): Day[] {
  return trip.days.slice(1).flatMap(({ day }) => (split([trip], trip, day).length === 2 ? [day] : []));
}

/** Cities, a month and a number of days. Nothing else about a trip is ever sent. */
export function toSend(trip: FoundTrip): NewPastTrip {
  return {
    name: nameOf(trip).slice(0, LIMITS.name),
    addedFrom: 'photos',
    month: firstDay(trip).slice(0, 7),
    stops: stopsOf(trip)
      .slice(0, LIMITS.stops)
      .map(({ city, days }) => ({ cityId: city.id, days })),
  };
}
