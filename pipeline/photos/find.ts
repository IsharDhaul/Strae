// Finds up to three photos of a city or a landmark and puts them on a page on this computer, for a
// person to pick from (PRD section 11, Place photos). Nothing here reaches the database or the app:
// save.ts does that, with the one a person picked.
//
//   npm run photos -- --city "Lisbon"
//   npm run photos -- --city "Lisbon, Portugal" --landmark "Belém Tower"
//
// Everything is in photos/work/<place>/, which git ignores. A run that stops can be run again: the
// searches and Gemini's answers are saved.

import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

import { findByName } from '../../src/lib/cities/names.ts';
import { normalizeName } from '../places/clean.ts';
import { footageCheck, quickClip } from '../shorts/config.ts';
import { cityInText, hasProof } from '../shorts/lib/city-label.ts';
import { downloadVideo } from '../shorts/lib/download.ts';
import { ClipUnavailable, printable, ShortsError } from '../shorts/lib/errors.ts';
import { fileExists, saveJson } from '../shorts/lib/files.ts';
import { homeOf, isElsewhere, type Home } from '../shorts/lib/other-place.ts';
import { Tries } from '../shorts/lib/retry.ts';
import { readCap } from '../shorts/lib/settings.ts';
import { Spending } from '../shorts/lib/spending.ts';
import { clipKey } from '../shorts/lib/used-clips.ts';
import { askOnce, citySeenIn, problemsOf, Verdict } from '../shorts/stages/footage-check.ts';
import { rankClips } from '../shorts/stages/footage.ts';
import type { StageContext } from '../shorts/stages/stage.ts';
import { photos } from './config.ts';
import { withoutDetails } from './jpeg.ts';
import { pageOf } from './page.ts';
import { searchPhotos, type FoundPhoto } from './pixabay.ts';
import { photoRequest, photoRules } from './questions.ts';

/** `file` is beside `choices.json`. `credit.text` is what the app shows. */
export type Choice = { id: string; file: string; credit: { text: string; url: string }; license: string; about: string; reason: string };
export type Choices = { cityId: number; city: string; country: string; landmark: string | null; photos: Choice[] };

export type Setup = Pick<StageContext, 'workFolder' | 'env' | 'log' | 'now' | 'fetch' | 'retryWaitMs' | 'geminiGapMs' | 'geminiCallsFile'>;

/** Returns the name of the place's folder. */
export async function findPhotos(args: string[], setup: Setup): Promise<string> {
  const { city, landmark } = readOptions(args);
  const { log } = setup;
  const cap = readCap(setup.env);
  const place = [city.name, city.countryCode, landmark ?? ''].map(toId).filter(Boolean).join('-');
  const folder = join(setup.workFolder, place);
  mkdirSync(folder, { recursive: true });
  // A run that finds nothing, or stops, must not leave an older page to pick from.
  for (const old of ['choices.json', 'page.html']) rmSync(join(folder, old), { force: true });
  log(`${landmark ? `${landmark}, ` : ''}${city.name}, ${city.country}`);

  const context: StageContext = {
    ...setup,
    folder,
    placesFolder: '',
    spending: new Spending(join(folder, 'spend.json'), cap),
    request: { id: place, format: 'quick', topic: landmark ?? city.name, city: city.name, areaId: null },
  };
  const { latitude, longitude } = city;
  const home = homeOf({ id: place, name: city.name, west: longitude, east: longitude, south: latitude, north: latitude, landmarks: [] }, city.name);
  const passed = await choose(context, home, landmark);
  if (passed.length === 0) throw new ShortsError('No photo passed, so there is nothing to pick. The place keeps no photo, and the app handles that.');

  const choices: Choices = { cityId: city.id, city: city.name, country: city.country, landmark, photos: passed };
  const page = join(folder, 'page.html');
  writeFileSync(page, pageOf(choices));
  saveJson(join(folder, 'choices.json'), choices);
  log(`${passed.length} to pick from. Open this in your browser: ${pathToFileURL(page)}`);
  log(`To save the one you pick: npm run save-photo -- ${place} <1 to ${passed.length}>`);
  return place;
}

/** Looks at upright photos first, and at wide ones only if those don't give enough. */
async function choose(context: StageContext, home: Home, landmark: string | null): Promise<Choice[]> {
  const { folder, workFolder, env, fetch, now, log } = context;
  const tries = new Tries(log, context.retryWaitMs);
  const query = [landmark, home.city].filter(Boolean).join(' ').slice(0, quickClip.maxQueryLength);
  const ask = photoRequest(home.city, landmark);
  const answers = join(folder, 'checks');
  mkdirSync(answers, { recursive: true });
  const passed: Choice[] = [];
  let looked = 0;

  for (const orientation of ['vertical', 'horizontal'] as const) {
    const found = await tries.call(() => searchPhotos(query, orientation, { env, fetch, now, cacheFolder: join(workFolder, 'searches') }));
    const here = found.filter(({ about }) => !isElsewhere(about, home));
    // The check sends the photo to Google, which may train on it on the free plan.
    const allowed = here.filter(({ noAiTraining }) => footageCheck.plan === 'paid' || !noAiTraining);
    const ranked = rankClips(allowed, query, { place: landmark, city: home.city });
    log(
      `${orientation === 'vertical' ? 'Upright' : 'Wide'}: ${found.length} photos. Left out ${found.length - here.length} whose text names another place, ` +
        `${here.length - allowed.length} not marked as fine for AI training, and ${allowed.length - ranked.length} that don't fit the search.`,
    );
    for (const photo of ranked) {
      if (passed.length === photos.choices || looked === photos.maxLooks) return passed;
      const file = `${clipKey(photo)}.jpg`;
      try {
        await tries.call(() => download(photo, join(folder, file), fetch));
      } catch (error) {
        if (!(error instanceof ClipUnavailable)) throw error;
        log(`${photo.credit.url}: ${error.message}. Trying the next one.`);
        continue;
      }
      looked += 1;
      const verdict = await askOnce({ context, tries, seconds: 0, folder: answers }, clipKey(photo), Verdict, photoRules, ask, async () => [join(folder, file)]);
      const problems = problemsWith(photo, verdict, home, landmark);
      log(`${photo.credit.url} ${problems.length > 0 ? `rejected: ${problems.join(', ')}` : 'passed'}. ${verdict.reason}`);
      if (problems.length > 0) {
        rmSync(join(folder, file));
        continue;
      }
      const { id, author, url } = photo.credit;
      passed.push({ id, file, credit: { text: `${author} / Pixabay`, url }, license: photo.license, about: photo.about, reason: verdict.reason });
    }
  }
  return passed;
}

export function problemsWith({ about }: Pick<FoundPhoto, 'about'>, verdict: Verdict, home: Home, landmark: string | null): string[] {
  const isProven = landmark ? verdict.confirmsPlace : hasProof({ seen: citySeenIn(verdict), text: cityInText({ about }, home, []) });
  return [
    ...(verdict.showsShot ? [] : ['does not show the scenery']),
    ...(isProven ? [] : [`nothing proves it is ${landmark ?? home.city}`]),
    ...problemsOf({ ...verdict, showsShot: true }).problems,
  ];
}

async function download(photo: FoundPhoto, file: string, get: typeof fetch): Promise<void> {
  if (fileExists(file)) return;
  const original = `${file}.original`;
  try {
    await downloadVideo('Pixabay', photo.file.url, original, get, { name: 'photo', type: 'image/jpeg' });
    writeFileSync(file, withoutDetails(readFileSync(original)));
  } finally {
    rmSync(original, { force: true });
  }
}

/** Safe as part of a folder's name. A name without Latin letters gets a code instead. */
function toId(name: string): string {
  return normalizeName(name).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || (name && createHash('sha256').update(name).digest('hex').slice(0, 8));
}

function readOptions(args: string[]) {
  let values;
  try {
    values = parseArgs({ args, options: { city: { type: 'string' }, landmark: { type: 'string' } } }).values;
  } catch (error) {
    throw new ShortsError((error as Error).message);
  }
  const name = values.city?.trim();
  if (!name) throw new ShortsError('Say which city: --city "Lisbon", and for a landmark also --landmark "Belém Tower".');
  const match = findByName(name).find((one) => one.kind === 'city');
  if (!match) throw new ShortsError('That city is not in our city list. Check the spelling, or add the country: --city "Lisbon, Portugal".');
  return { city: match.city, landmark: values.landmark?.trim() || null };
}

if (import.meta.main) {
  try {
    await findPhotos(process.argv.slice(2), {
      workFolder: fileURLToPath(new URL('./work/', import.meta.url)),
      // The shorts builder's own count, because Google's limit is for the key.
      geminiCallsFile: join(homedir(), '.strae', 'gemini-calls.json'),
      env: process.env,
      log: console.log,
      fetch,
      now: new Date(),
    });
  } catch (error) {
    console.error(printable(error, process.env));
    process.exitCode = 1;
  }
}
