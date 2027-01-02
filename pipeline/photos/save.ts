// Saves the one photo a person picked: our own copy goes in the public place-photos bucket, and its
// address, credit and source go on the city or the sight. Running it again changes nothing.
//
//   npm run save-photo -- <place> <number>           to the private database on this computer
//   npm run save-photo -- <place> <number> --real    to the real one
//   npm run save-photo -- <place> <number> --id <id of the sight>    when the name fits none, or several
//
// `npm run photos` prints <place>, and its page numbers the photos.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { cityById, milesBetween } from '../../src/lib/cities/index.ts';
import { normalizeName } from '../places/clean.ts';
import { printable, ShortsError } from '../shorts/lib/errors.ts';
import { fileExists, readJson } from '../shorts/lib/files.ts';
import { sightKinds, wordsOf } from '../shorts/lib/places.ts';
import { readSetting } from '../shorts/lib/settings.ts';
import { codeOf, connect, projectAddress } from '../video/database.ts';
import type { Choices } from './find.ts';

const BUCKET = 'place-photos';
const NEAR_MILES = 30;
/** Supabase gives at most this many rows at once. */
const PAGE = 1000;
const SHOWN = 10;
const UPLOAD_WAIT_MS = 60_000;

type Photo = { photo_url: string | null; photo_credit: string | null; photo_source: string | null };
type Row = Photo & { id: string | number; name: string };
type Sight = Row & { latitude: number; longitude: number };
type Rows = ReturnType<typeof connect>['rows'];

const PHOTO = 'photo_url,photo_credit,photo_source';

export async function savePhoto(args: string[], { workFolder, env, log }: { workFolder: string; env: NodeJS.ProcessEnv; log: (line: string) => void }): Promise<void> {
  const { place, number, sightId, isReal } = readOptions(args);
  const folder = join(workFolder, place);
  if (!/^[a-z0-9-]+$/.test(place) || !fileExists(join(folder, 'choices.json'))) throw new ShortsError('There are no photos to pick from under that name. Run "npm run photos" first.');
  const choices = readJson<Choices>(join(folder, 'choices.json'));
  const picked = choices.photos[number - 1];
  if (!picked) throw new ShortsError(`Pick a number from 1 to ${choices.photos.length}.`);

  const address = projectAddress(env, isReal);
  const { rows } = connect(env, isReal);
  const table = choices.landmark === null ? 'cities' : 'places';
  const row = choices.landmark === null ? await findCityRow(rows, choices.cityId) : await findSight(rows, choices, choices.landmark, sightId);

  const path = `${table}/${row.id}/pixabay-${picked.id}.jpg`;
  const photo: Photo = { photo_url: new URL(`/storage/v1/object/public/${BUCKET}/${path}`, address).href, photo_credit: picked.credit.text, photo_source: picked.credit.url };
  if (row.photo_url === photo.photo_url && row.photo_credit === photo.photo_credit && row.photo_source === photo.photo_source) {
    log(`${row.name} already has this photo. Nothing was changed.`);
    return;
  }
  // The file goes first, so the app never gets an address with nothing behind it.
  await upload(new URL(`/storage/v1/object/${BUCKET}/${path}`, address), readSetting(env, 'SUPABASE_SECRET_KEY'), readFileSync(join(folder, picked.file)));
  const saved = await rows('save the photo', 'PATCH', `${table}?id=eq.${row.id}&select=id`, photo);
  if (saved.length !== 1) throw new ShortsError(`${row.name} is no longer in the database, so its photo was not saved.`);
  log(`${row.name} now has photo ${number}, by ${picked.credit.text}${row.photo_url ? '. It replaces the one it had' : ''}.`);
  log(photo.photo_url!);
}

async function findCityRow(rows: Rows, id: number): Promise<Row> {
  const [city] = await rows<Row>('look for the city', 'GET', `cities?id=eq.${id}&select=id,name,${PHOTO}`);
  if (!city) throw new ShortsError('The database does not have this city. Run: npm run load -- --cities-only');
  return city;
}

/**
 * The one sight near the city with the landmark's name. Only sights are asked for, so a stock photo
 * can never stand for a restaurant, hotel, shop, bar or club. A sight can belong to a town next to the
 * city, so distance decides and not its city.
 */
async function findSight(rows: Rows, { cityId, city }: Choices, landmark: string, sightId: string | null): Promise<Row> {
  const middle = cityById(cityId);
  if (!middle) throw new ShortsError('This city is no longer in our city list. Run "npm run photos" again.');
  const reach = NEAR_MILES / 69;
  const wide = reach / Math.cos((middle.latitude * Math.PI) / 180);
  const near = [
    `latitude=gte.${middle.latitude - reach}`, `latitude=lte.${middle.latitude + reach}`,
    `longitude=gte.${middle.longitude - wide}`, `longitude=lte.${middle.longitude + wide}`,
  ].join('&');
  const sights: Sight[] = [];
  for (;;) {
    const path = `places?kind=in.(${[...sightKinds].join()})&is_closed=is.false&${near}&select=id,name,latitude,longitude,${PHOTO}&order=id&limit=${PAGE}&offset=${sights.length}`;
    const more = await rows<Sight>('look for the landmark', 'GET', path);
    sights.push(...more);
    if (more.length < PAGE) break;
  }
  const here = sights.filter((sight) => milesBetween(sight, middle) <= NEAR_MILES);

  if (sightId !== null) {
    const chosen = here.find(({ id }) => id === sightId);
    if (!chosen) throw new ShortsError(`That ID is not an open sight near ${city}. Only sights get a photo, never a restaurant, hotel, shop, bar or club.`);
    return chosen;
  }
  const same = here.filter(({ name }) => namesOf(name).includes(normalizeName(landmark)));
  if (same.length === 1) return same[0];
  const words = wordsOf(landmark);
  const close = same.length > 0 ? same : here.filter(({ name }) => words.some((word) => wordsOf(name).includes(word)));
  const list = close.slice(0, SHOWN).map(({ id, name, latitude, longitude }) => `\n- ${name} (${latitude.toFixed(4)}, ${longitude.toFixed(4)}): --id ${id}`);
  const start = same.length > 0 ? `${same.length} sights near ${city} are called ${landmark}` : `No sight near ${city} is called ${landmark}`;
  throw new ShortsError(`${start}, so nothing was saved.${list.length > 0 ? ` Run it again with one of these:${list.join('')}` : ''}`);
}

/** "Torre de Belém (Belém Tower)" is also each of the two. */
function namesOf(name: string): string[] {
  const inside = [...name.matchAll(/\(([^)]+)\)/g)].map(([, one]) => one);
  return [name, name.replace(/\([^)]*\)/g, ' '), ...inside].map(normalizeName).filter(Boolean);
}

/** Writes over the same file, so a run that stopped after this can be run again. */
async function upload(address: URL, secretKey: string, file: Buffer): Promise<void> {
  const answer = await fetch(address, {
    method: 'POST',
    headers: { apikey: secretKey, 'content-type': 'image/jpeg', 'x-upsert': 'true', 'cache-control': 'max-age=31536000' },
    body: new Uint8Array(file),
    signal: AbortSignal.timeout(UPLOAD_WAIT_MS),
  }).catch(() => null);
  if (!answer) throw new ShortsError("Could not save the photo's file: the database can't be reached.");
  if (!answer.ok) throw new ShortsError(`Could not save the photo's file: ${await codeOf(answer)}. The database may not have the place-photos bucket yet.`);
}

function readOptions(args: string[]): { place: string; number: number; sightId: string | null; isReal: boolean } {
  try {
    const { values, positionals } = parseArgs({ args, options: { real: { type: 'boolean', default: false }, id: { type: 'string' } }, allowPositionals: true });
    const [place, number] = positionals;
    if (positionals.length === 2 && /^[1-9]$/.test(number)) return { place, number: Number(number), sightId: values.id ?? null, isReal: values.real };
  } catch {
    // The message below says it better than Node does.
  }
  throw new ShortsError('Say which photo you picked: npm run save-photo -- <place> <number>');
}

if (import.meta.main) {
  try {
    await savePhoto(process.argv.slice(2), { workFolder: fileURLToPath(new URL('./work/', import.meta.url)), env: process.env, log: console.log });
  } catch (error) {
    console.error(printable(error, process.env));
    process.exitCode = 1;
  }
}
