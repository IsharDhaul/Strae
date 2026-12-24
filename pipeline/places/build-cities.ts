/// <reference types="node" />
// Rebuilds src/lib/cities/cities.json, the city list the app uses to name photos, from GeoNames.
//
// Download cities1000.zip and countryInfo.txt from https://download.geonames.org/export/dump/,
// unzip the first, then run this with Node 24, which needs no packages:
//   node pipeline/places/build-cities.ts <cities1000.txt> <countryInfo.txt>
//
// GeoNames lists the districts and suburbs of big cities as if they were cities. Someone who
// was in Paris should not be told they went to "Paris 15 Vaugirard", so each city gets a radius
// from its population, and much smaller places inside that radius are left out.

import { readFileSync, writeFileSync } from 'node:fs';

type City = {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  country: string;
  population: number;
  radiusKm: number;
};

// Below this, GeoNames mostly has unknown populations and names a traveler would not recognise.
const MIN_POPULATION = 500;
// Gives Paris about 15 km and New York about 30 km. Versailles and Santa Monica stay separate.
const RADIUS_KM_PER_SQRT_PERSON = 0.01;
const MAX_RADIUS_KM = 35;
// Brooklyn (a third of New York) is absorbed. Yokohama (over a third of Tokyo) is not.
const ABSORB_RATIO = 3;
const KM_PER_DEGREE = 111.2;

const [citiesPath, countriesPath] = process.argv.slice(2);
if (!citiesPath || !countriesPath) {
  throw new Error('Usage: node pipeline/places/build-cities.ts <cities1000.txt> <countryInfo.txt>');
}

// Columns are listed in https://download.geonames.org/export/dump/readme.txt
const cities: City[] = readRows(citiesPath)
  .map((row) => {
    const population = Number(row[14]);
    return {
      id: row[0],
      name: row[1],
      latitude: Number(row[4]),
      longitude: Number(row[5]),
      country: row[8],
      population,
      radiusKm: Math.min(MAX_RADIUS_KM, RADIUS_KM_PER_SQRT_PERSON * Math.sqrt(population)),
    };
  })
  .filter((city) => city.population >= MIN_POPULATION)
  .sort((a, b) => b.population - a.population || Number(a.id) - Number(b.id));

// Largest first, so a city is only ever compared with bigger ones that were kept.
const keptByCell = new Map<string, City[]>();
for (const city of cities) {
  if (isAbsorbed(city)) continue;
  const key = cellKey(Math.floor(city.latitude), Math.floor(city.longitude));
  const cell = keptByCell.get(key);
  if (cell) cell.push(city);
  else keptByCell.set(key, [city]);
}

const cells: Record<string, string> = {};
for (const key of [...keptByCell.keys()].sort()) {
  cells[key] = keptByCell
    .get(key)!
    .map((c) =>
      [c.id, c.name, c.country, c.latitude.toFixed(3), c.longitude.toFixed(3), c.radiusKm.toFixed(1)].join('\t'),
    )
    .join('\n');
}

const usedCountries = new Set([...keptByCell.values()].flat().map((city) => city.country));
const countries: Record<string, string> = {};
for (const row of readRows(countriesPath)) {
  if (usedCountries.has(row[0])) countries[row[0]] = row[4];
}
for (const code of usedCountries) {
  if (!countries[code]) throw new Error(`No country name for ${code}`);
}

const output = new URL('../../src/lib/cities/cities.json', import.meta.url);
writeFileSync(output, JSON.stringify({ countries, cells }, null, 1) + '\n');
const keptCount = [...keptByCell.values()].reduce((sum, cell) => sum + cell.length, 0);
console.log(`Read ${cities.length} cities, kept ${keptCount} in ${keptByCell.size} cells`);

function readRows(path: string): string[][] {
  return readFileSync(path, 'utf8')
    .split('\n')
    .filter((line) => line !== '' && !line.startsWith('#'))
    .map((line) => line.split('\t'));
}

function cellKey(latitude: number, longitude: number): string {
  return `${latitude},${((longitude + 540) % 360) - 180}`;
}

function isAbsorbed(city: City): boolean {
  const kmPerLongitude = KM_PER_DEGREE * Math.cos((city.latitude * Math.PI) / 180);
  const reach = Math.ceil(MAX_RADIUS_KM / Math.max(kmPerLongitude, 1));
  const row = Math.floor(city.latitude);
  const column = Math.floor(city.longitude);
  for (let y = row - 1; y <= row + 1; y++) {
    for (let x = column - reach; x <= column + reach; x++) {
      for (const big of keptByCell.get(cellKey(y, x)) ?? []) {
        if (big.country !== city.country || big.population < city.population * ABSORB_RATIO) continue;
        const east = (((big.longitude - city.longitude + 540) % 360) - 180) * kmPerLongitude;
        const north = (big.latitude - city.latitude) * KM_PER_DEGREE;
        if (Math.hypot(east, north) <= big.radiusKm) return true;
      }
    }
  }
  return false;
}
