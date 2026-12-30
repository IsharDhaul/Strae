import { findCity, type City } from '../cities';
import type { Day } from '../shapes';

type Point = { latitude: number; longitude: number };

export type Photo = { id: string; takenAt: number; place: Point | null };

export const HOUR_MS = 60 * 60 * 1000;
export const DAY_MS = 24 * HOUR_MS;

export type NameCity = (place: Point) => City | null;

/** Photos bunch up in the same few streets, so most are named without a search. */
export function makeCityNamer(): NameCity {
  const known = new Map<string, City | null>();
  return ({ latitude, longitude }) => {
    const key = `${latitude.toFixed(2)},${longitude.toFixed(2)}`;
    let city = known.get(key);
    if (city === undefined) {
      city = findCity(latitude, longitude);
      known.set(key, city);
    }
    return city;
  };
}

/** The day it was where the photo was taken, not on this phone. The sun is close enough for a day. */
export function dayThere(takenAt: number, longitude: number): Day {
  return new Date(takenAt + Math.round(longitude / 15) * HOUR_MS).toISOString().slice(0, 10);
}

/** A camera with the wrong date would put a trip in the future, which the server refuses. */
export const isFromTheFuture = ({ takenAt }: Photo) => takenAt > Date.now() + HOUR_MS;
