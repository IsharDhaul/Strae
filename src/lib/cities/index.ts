// Names the city at a point, on the phone and offline, so the photo import never sends a
// location anywhere (PRD rules 16 and 22). The list is built by pipeline/places/build-cities.ts.
//
// Cities are stored in one-degree squares, so naming a photo reads only the squares around it.
// Every city has a radius that grows with its population. A point inside one or more of them
// goes to the city it is deepest inside; otherwise it goes to the city whose edge is nearest.

import data from './cities.json' with { type: 'json' };

export type City = {
  /** GeoNames ID. It stays the same when the list is rebuilt. */
  id: number;
  name: string;
  /** Two-letter ISO code. */
  countryCode: string;
  country: string;
  latitude: number;
  longitude: number;
};

type Point = { latitude: number; longitude: number };
type ListedCity = City & { radiusKm: number };

/** Farther than this from every city's edge, a point has no city. */
const MAX_KM_FROM_EDGE = 50;
/** The largest radius in the list. Must match build-cities.ts. */
const MAX_RADIUS_KM = 35;
const KM_PER_DEGREE = 111.2;
const KM_PER_MILE = 1.609344;

const cells: Record<string, string | undefined> = data.cells;
const countries: Record<string, string | undefined> = data.countries;
const parsedCells = new Map<string, ListedCity[]>();

/** The city at this point, or null in the wilderness, at sea, or if the point is not valid. */
export function findCity(latitude: number, longitude: number): City | null {
  if (!(Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180)) return null;

  let inside: ListedCity | null = null;
  let insideShare = 1;
  let nearest: ListedCity | null = null;
  let nearestEdgeKm = MAX_KM_FROM_EDGE;

  for (const city of citiesAround(latitude, longitude)) {
    const distanceKm = kmBetween(latitude, longitude, city.latitude, city.longitude);
    const share = distanceKm / city.radiusKm;
    if (share <= insideShare) {
      inside = city;
      insideShare = share;
    }
    if (distanceKm - city.radiusKm <= nearestEdgeKm) {
      nearest = city;
      nearestEdgeKm = distanceKm - city.radiusKm;
    }
  }

  const found = inside ?? nearest;
  return found && withoutRadius(found);
}

/** By GeoNames ID. Reads the list as text, because taking all of it apart is slow on a phone. */
export function cityById(id: number): City | null {
  const start = `${id}\t`;
  for (const key of Object.keys(cells)) {
    const text = cells[key];
    if (text?.startsWith(start) || text?.includes(`\n${start}`)) {
      const city = readCell(key).find((listed) => listed.id === id);
      return city ? withoutRadius(city) : null;
    }
  }
  return null;
}

/** Every city whose center is within this many miles, up to 50. */
export function citiesWithin(miles: number, { latitude, longitude }: Point): City[] {
  return [...citiesAround(latitude, longitude)]
    .filter((city) => milesBetween(city, { latitude, longitude }) <= miles)
    .map(withoutRadius);
}

/** In a straight line, not rounded. */
export function milesBetween(a: Point, b: Point): number {
  return kmBetween(a.latitude, a.longitude, b.latitude, b.longitude) / KM_PER_MILE;
}

/** Every city in the list. The pipeline copies these into the database; the app has no need to. */
export function allCities(): City[] {
  return Object.keys(cells).flatMap(readCell).map(withoutRadius);
}

/** For names.ts, which reads every name once. A row's place in its square stays the same while the app is open. */
export const cellKeys = Object.keys(cells);
export const linesIn = (key: string): string[] => cells[key]?.split('\n') ?? [];
export const cityAt = (key: string, row: number): City => withoutRadius(readCell(key)[row]);
export const allCountries = Object.entries(data.countries).map(([countryCode, country]) => ({
  countryCode,
  country: country.trim(),
}));

function withoutRadius({ radiusKm: _, ...city }: ListedCity): City {
  return city;
}

function* citiesAround(latitude: number, longitude: number): Generator<ListedCity> {
  const reachDegrees = (MAX_KM_FROM_EDGE + MAX_RADIUS_KM) / KM_PER_DEGREE;
  // Degrees of longitude shrink towards the poles, so more squares are needed there.
  const widest = Math.min(89, Math.abs(latitude) + reachDegrees);
  const reachLongitude = Math.min(179, reachDegrees / Math.cos((widest * Math.PI) / 180));

  for (let y = Math.floor(latitude - reachDegrees); y <= Math.floor(latitude + reachDegrees); y++) {
    for (let x = Math.floor(longitude - reachLongitude); x <= Math.floor(longitude + reachLongitude); x++) {
      // Wraps across the date line, so Fiji works from both sides.
      yield* readCell(`${y},${((x + 540) % 360) - 180}`);
    }
  }
}

function readCell(key: string): ListedCity[] {
  const parsed = parsedCells.get(key);
  if (parsed) return parsed;

  const cities = (cells[key]?.split('\n') ?? []).map((line) => {
    const [id, name, countryCode, latitude, longitude, radiusKm] = line.split('\t');
    return {
      id: Number(id),
      name,
      countryCode,
      country: countries[countryCode] ?? countryCode,
      latitude: Number(latitude),
      longitude: Number(longitude),
      radiusKm: Number(radiusKm),
    };
  });
  parsedCells.set(key, cities);
  return cities;
}

function kmBetween(latitudeA: number, longitudeA: number, latitudeB: number, longitudeB: number): number {
  const radians = Math.PI / 180;
  const a =
    Math.sin(((latitudeB - latitudeA) * radians) / 2) ** 2 +
    Math.cos(latitudeA * radians) *
      Math.cos(latitudeB * radians) *
      Math.sin(((longitudeB - longitudeA) * radians) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(a)));
}
