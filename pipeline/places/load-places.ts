// Loads the app's city list, then the checked places of the areas you name, into Supabase.
// Cities go first because every place belongs to one. Running it again updates the same rows.
// It never deletes, because trips can point to a place.
//
//   npm run load -- <area> <area>     area IDs from areas.json. Run "npm run sights" first
//   npm run load -- --cities-only
//
// This uses the secret key, which skips every access rule, so it only ever runs here.

import { existsSync, readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';

import { allCities, findCity } from '../../src/lib/cities/index.ts';
import type { Place } from './clean.ts';

const BATCH = 1000;

const { values: options, positionals: areaIds } = parseArgs({
  options: { 'cities-only': { type: 'boolean', default: false } },
  allowPositionals: true,
});
if (options['cities-only'] === areaIds.length > 0) {
  throw new Error('Name the areas to load, or use --cities-only.');
}

const envFile = new URL('../../.env', import.meta.url);
if (existsSync(envFile)) process.loadEnvFile(envFile);
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;
if (!url || !secretKey) {
  throw new Error('Fill in EXPO_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY in .env first.');
}

// Reads and checks every area before writing anything, so a typo can't leave half a load behind.
const areas = areaIds.map((id) => ({ id, rows: readArea(id) }));

const cities = allCities().map((city) => ({
  id: city.id,
  name: city.name,
  country_code: city.countryCode,
  country: city.country,
  latitude: city.latitude,
  longitude: city.longitude,
}));
await upsert('cities', 'id', cities);
console.log(`Loaded ${cities.length} cities`);

for (const { id, rows } of areas) {
  await upsert('places', 'overture_id', rows);
  console.log(`${id}: loaded ${rows.length} places`);
}

function readArea(id: string) {
  const file = new URL(`./work/checked/${id}.json`, import.meta.url);
  if (!existsSync(file)) throw new Error(`No checked places for "${id}". Run "npm run places" and "npm run sights".`);
  const { places }: { places: Place[] } = JSON.parse(readFileSync(file, 'utf8'));
  return places.map((place) => {
    const city = findCity(place.latitude, place.longitude);
    if (!city) throw new Error(`No city near ${place.name} (${place.overtureId})`);
    return {
      overture_id: place.overtureId,
      foursquare_id: place.foursquareId,
      area_id: place.areaId,
      city_id: city.id,
      name: place.name,
      kind: place.kind,
      category: place.category,
      latitude: place.latitude,
      longitude: place.longitude,
      address: place.address,
      website: place.website,
      confidence: place.confidence,
      sources: place.sources,
      source_updated_at: place.sourceUpdatedAt,
    };
  });
}

/** Adds the rows, or updates the ones whose key is already there. */
async function upsert(table: string, key: string, rows: object[]): Promise<void> {
  for (let start = 0; start < rows.length; start += BATCH) {
    const response = await fetch(`${url}/rest/v1/${table}?on_conflict=${key}`, {
      method: 'POST',
      headers: {
        apikey: secretKey!,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify(rows.slice(start, start + BATCH)),
      signal: AbortSignal.timeout(60_000),
    });
    if (!response.ok) {
      throw new Error(`${table}, from row ${start}: ${response.status} ${await response.text()}`);
    }
  }
}
