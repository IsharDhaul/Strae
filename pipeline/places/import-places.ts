// Reads the places in each launch area from Overture's open data and saves them as one JSON
// file per area in places/work/. Loading them into Supabase waits for the places table (F2).
//
// areas.json is private, because it is our launch plan. Git ignores it.
//
//   npm run places                                              every area in areas.json
//   npm run places -- --areas places/fixtures/areas.json        try it on the sample areas
//   npm run places -- --release 2026-12-16.0                    use one Overture release

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';

import { DuckDBInstance, listValue } from '@duckdb/node-api';

import { cleanPlaces, missingLandmarks, type Area, type OvertureRow } from './clean.ts';
import { categories } from './kinds.ts';

const BUCKET = 'https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com';

const { values: options } = parseArgs({
  options: { areas: { type: 'string' }, release: { type: 'string' } },
});

const areasPath = options.areas ?? new URL('./areas.json', import.meta.url);
if (!existsSync(areasPath)) {
  throw new Error('No list of launch areas. It is private, so make places/areas.json as pipeline/README.md says.');
}
const areas: Area[] = JSON.parse(readFileSync(areasPath, 'utf8'));

const release = options.release ?? (await latestRelease());
const work = new URL('./work/', import.meta.url);
mkdirSync(work, { recursive: true });

const connection = await (await DuckDBInstance.create()).connect();
await connection.run('INSTALL httpfs; LOAD httpfs');
// Plain web links, not s3:// ones: with those, DuckDB sends any AWS keys it finds on this computer.
const files = await listBucket(`release/${release}/theme=places/type=place/`, 'Key');
if (files.length === 0) throw new Error(`Overture has no places for release ${release}`);

let failed = false;
for (const area of areas) {
  const rows = await readArea(area);
  const places = cleanPlaces(rows, area);
  const missing = missingLandmarks(places, area);
  if (missing.length > 0) {
    failed = true;
    console.error(`${area.name}: not saved, because these landmarks are missing: ${missing.join(', ')}`);
    continue;
  }
  writeFileSync(new URL(`${area.id}.json`, work), JSON.stringify({ release, area, places }, null, 1) + '\n');
  console.log(`${area.name}: saved ${places.length} of ${rows.length} possible places`);
}
connection.closeSync();
if (failed) process.exitCode = 1;

/** Overture keeps only its last few releases, so a fixed one would stop working. */
async function latestRelease(): Promise<string> {
  const latest = (await listBucket('release/', 'Prefix'))
    .map((prefix) => /^release\/([\d.-]+)\/$/.exec(prefix)?.[1])
    .filter((name) => name !== undefined)
    .sort()
    .at(-1);
  if (!latest) throw new Error('Overture lists no releases');
  return latest;
}

/** The files ("Key") or folders ("Prefix") directly inside a folder of Overture's bucket. */
async function listBucket(folder: string, tag: 'Key' | 'Prefix'): Promise<string[]> {
  const response = await fetch(`${BUCKET}/?list-type=2&delimiter=/&prefix=${encodeURIComponent(folder)}`);
  if (!response.ok) throw new Error(`Could not list ${folder} in Overture's bucket: ${response.status}`);
  const names = (await response.text()).matchAll(new RegExp(`<${tag}>([^<]+)</${tag}>`, 'g'));
  return [...names].map((match) => match[1]).filter((name) => name !== folder);
}

async function readArea(area: Area): Promise<OvertureRow[]> {
  const reader = await connection.runAndReadAll(
    `SELECT
       id,
       names.primary AS name,
       (bbox.ymin + bbox.ymax) / 2 AS latitude,
       (bbox.xmin + bbox.xmax) / 2 AS longitude,
       basic_category AS category,
       confidence,
       operating_status AS status,
       addresses[1].freeform AS address,
       websites[1] AS website,
       to_json([{ dataset: s.dataset, recordId: s.record_id, updatedAt: s.update_time }
         FOR s IN sources IF coalesce(s.property, '') = '']) AS sources
     FROM read_parquet($files)
     WHERE bbox.xmin BETWEEN $west AND $east
       AND bbox.ymin BETWEEN $south AND $north
       AND list_contains($categories, basic_category)`,
    { west: area.west, east: area.east, south: area.south, north: area.north, categories: listValue(categories), files: listValue(files.map((file) => `${BUCKET}/${file}`)) },
  );
  return reader.getRowObjectsJson().map((row) => ({
    ...(row as Omit<OvertureRow, 'sources'>),
    sources: JSON.parse(String(row.sources)),
  }));
}
