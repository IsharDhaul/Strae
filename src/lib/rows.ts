// Turns the database rows that several files in src/lib/data/ read into the shapes screens get.
import type { BoardRow, ClipCredit, City, Day, Money, OpeningHours, Person, Photo, Place, PlaceKind, Price } from './shapes';
import type { Json } from './database-types';
import { supabase } from './supabase';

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

/** The columns `toPerson` needs, from the `people` view. */
/** Where profile photos are kept. */
export const PROFILE_PHOTOS = 'profile-photos';

export const PERSON = 'id, name, username, photo_path';

type PersonRow = { id: string | null; name: string | null; username: string | null; photo_path: string | null };

/** The view answers with nothing for someone who deleted their account or is no longer linked to the reader. */
export function toPersonOrNull(row: PersonRow | null): Person | null {
  return row && toPerson(row);
}

export function toPerson(row: PersonRow): Person {
  // Views may say null for any column. The name and username are empty only until onboarding.
  return { id: row.id ?? '', name: row.name ?? '', username: row.username ?? '', photo: toProfilePhoto(row.photo_path) };
}

export function toProfilePhoto(path: string | null): Photo | null {
  if (path === null) return null;
  // Works the address out on the phone, without a request.
  return { url: supabase.storage.from(PROFILE_PHOTOS).getPublicUrl(path).data.publicUrl, credit: null };
}

/** For a row of the `get_board` function. */
export function toBoardRow(row: {
  place: number;
  user_id: string;
  name: string;
  username: string;
  photo_path: string | null;
  value: number;
  countries: number;
  days_away: number | null;
}): BoardRow {
  return {
    position: row.place,
    person: toPerson({ ...row, id: row.user_id }),
    value: row.value,
    countries: row.countries,
    daysAway: row.days_away,
  };
}

export const PLACE = `id, name, kind, neighborhood, description, latitude, longitude, photo_url, photo_credit, hours, hours_source, hours_checked_on, city:cities(${CITY})` as const;

type PlaceRow = {
  id: string;
  name: string;
  kind: PlaceKind;
  neighborhood: string | null;
  description: string | null;
  latitude: number;
  longitude: number;
  photo_url: string | null;
  photo_credit: string | null;
  hours: Json;
  hours_source: string | null;
  hours_checked_on: string | null;
  city: CityRow;
};

export function toPlace(row: PlaceRow): Place {
  return {
    id: row.id,
    name: row.name,
    kind: row.kind,
    city: toCity(row.city),
    neighborhood: row.neighborhood,
    description: row.description,
    latitude: row.latitude,
    longitude: row.longitude,
    photo: row.photo_url === null ? null : { url: row.photo_url, credit: row.photo_credit },
    hours: toHours(row),
  };
}

/** Null is a nightlife place for a reader under 18: the database leaves the row out. */
export function toPlaceOr18Plus(row: PlaceRow | null): Place | null {
  return row && toPlace(row);
}

function toHours({ hours, hours_source: url, hours_checked_on: checkedOn }: PlaceRow): OpeningHours | null {
  if (hours === null || checkedOn === null) return null;
  // The pipeline checks the shape before saving (docs/tables.md, "The shape of places.hours").
  const saved = hours as unknown as Partial<Omit<OpeningHours, 'source' | 'checkedOn'>>;
  return {
    always: saved.always ?? false,
    weekly: saved.weekly ?? null,
    seasons: saved.seasons ?? [],
    exceptions: saved.exceptions ?? [],
    lastEntry: saved.lastEntry ?? null,
    // Hours from OpenStreetMap will come from their own table (C11), never from this column.
    source: { kind: 'venue', url },
    checkedOn,
  };
}

/** For a `clips` row read with `CREDIT`. */
export const CREDIT = 'id, uploader:people!clips_uploader_id_fkey(username)';

/** Null when there was no clip, or it has been taken down. */
export function toCredit(row: { id: string; uploader: { username: string | null } | null } | null): ClipCredit | null {
  return row && { clipId: row.id, by: row.uploader?.username ?? null };
}

export function toMoney(amount: number | null, currency: string | null): Money | null {
  return amount === null || currency === null ? null : { amount, currency };
}

export function toPrice(amount: number | null, currency: string | null, checkedOn: Day | null): Price | null {
  const money = toMoney(amount, currency);
  return money && checkedOn !== null ? { ...money, checkedOn } : null;
}
