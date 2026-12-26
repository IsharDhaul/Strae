// Turns the database rows that several files in src/lib/data/ read into the shapes screens get.
import type { City, Person } from './shapes';

/** The columns `toCity` needs. Written once, so no request forgets one. */
export const CITY = 'id, name, country_code, country, region, latitude, longitude, photo_url, photo_credit';

type CityRow = {
  id: number;
  name: string;
  country_code: string;
  country: string;
  region: string | null;
  latitude: number;
  longitude: number;
  photo_url: string | null;
  photo_credit: string | null;
};

export function toCity(row: CityRow): City {
  return {
    id: row.id,
    name: row.name,
    countryCode: row.country_code,
    country: row.country,
    region: row.region,
    latitude: row.latitude,
    longitude: row.longitude,
    photo: row.photo_url === null ? null : { url: row.photo_url, credit: row.photo_credit },
  };
}

type PersonRow = { id: string; name: string | null; username: string | null };

/** `photo` stays null until there is somewhere to keep profile photos (B1). */
export function toPerson(row: PersonRow): Person {
  // Both are empty only until the name step of onboarding.
  return { id: row.id, name: row.name ?? '', username: row.username ?? '', photo: null };
}
