// Rebuilds src/lib/cities/metros.json: how many people live in and around each well-known city. The
// phone uses it to pick someone's main city, so San Francisco beats San Jose, which has more people
// inside its own borders (PRD section 6.5).
//
// The numbers come from Natural Earth's populated places, which are in the public domain. Download
// ne_10m_populated_places.geojson from https://github.com/nvkelso/natural-earth-vector, then run:
//   cd pipeline && npm run metros -- <ne_10m_populated_places.geojson>

import { readFileSync, writeFileSync } from 'node:fs';

import { z } from 'zod';

import { allCities, milesBetween, type City } from '../../src/lib/cities/index.ts';

// The two lists put a city's center in slightly different spots. A shared name may be farther off.
const MAX_MILES = 3;
const MAX_MILES_SAME_NAME = 15;

const Places = z.object({
  features: z.array(
    z.object({
      properties: z.object({
        NAME: z.string(),
        NAMEASCII: z.string().nullable(),
        LATITUDE: z.number(),
        LONGITUDE: z.number(),
        POP_MAX: z.number(),
      }),
    }),
  ),
});

const [path] = process.argv.slice(2);
if (!path) throw new Error('Usage: npm run metros -- <ne_10m_populated_places.geojson>');

const byCell = new Map<string, City[]>();
for (const city of allCities()) {
  const key = `${Math.floor(city.latitude)},${Math.floor(city.longitude)}`;
  byCell.set(key, [...(byCell.get(key) ?? []), city]);
}

const metros: Record<string, number> = {};
let unmatched = 0;
const places = Places.parse(JSON.parse(readFileSync(path, 'utf8'))).features.map((feature) => feature.properties);
for (const place of places) {
  const thousands = Math.round(place.POP_MAX / 1000);
  if (thousands < 1) continue;
  const names = [place.NAME, place.NAMEASCII].map((name) => name?.toLowerCase());
  const point = { latitude: place.LATITUDE, longitude: place.LONGITUDE };
  const near = around(point)
    .map((city) => ({ city, miles: milesBetween(city, point), sameName: names.includes(city.name.toLowerCase()) }))
    .filter(({ miles, sameName }) => miles <= (sameName ? MAX_MILES_SAME_NAME : MAX_MILES))
    .sort((a, b) => Number(b.sameName) - Number(a.sameName) || a.miles - b.miles);
  if (near.length === 0) {
    unmatched += 1;
    continue;
  }
  const { id } = near[0].city;
  metros[id] = Math.max(metros[id] ?? 0, thousands);
}

const output = new URL('../../src/lib/cities/metros.json', import.meta.url);
writeFileSync(output, JSON.stringify(metros) + '\n');
console.log(`Read ${places.length} places, matched ${Object.keys(metros).length} cities, ${unmatched} not in our list`);

function around({ latitude, longitude }: { latitude: number; longitude: number }): City[] {
  const cities: City[] = [];
  for (let y = Math.floor(latitude) - 1; y <= Math.floor(latitude) + 1; y++) {
    for (let x = Math.floor(longitude) - 1; x <= Math.floor(longitude) + 1; x++) {
      cities.push(...(byCell.get(`${y},${x}`) ?? []));
    }
  }
  return cities;
}
