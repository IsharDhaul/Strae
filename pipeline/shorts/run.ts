// Makes one short. Each stage saves its answer in shorts/work/<short-id>/, which git ignores, and a
// stage whose answer is already there is skipped, except the final check. That is how --resume starts where it failed. A dropped topic can't be resumed.
//
//   npm run shorts -- --format quick --topic "sunrise by the lake" --city "<city>"
//   npm run shorts -- --format quick --topic "…" --city "<city>" --area <area-id>
//   npm run shorts -- --format quick --topic "…" --city "<city>" --mood upbeat
//   npm run shorts -- --format quick --topic "…" --city "<city>" --style switch
//   npm run shorts -- --format quick --topic "…" --city "<city>" --style ranking --count 4
//   npm run shorts -- --resume <short-id>

import { mkdirSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { normalizeName } from '../places/clean.ts';
import { styles } from './config.ts';
import { printable, ShortsError, TopicDropped } from './lib/errors.ts';
import { fileExists, readJson, saveJson } from './lib/files.ts';
import { MOODS } from './lib/music.ts';
import { readCap } from './lib/settings.ts';
import { Spending } from './lib/spending.ts';
import { STYLES } from './lib/styles.ts';
import { clipKey, markUsed } from './lib/used-clips.ts';
import { cutStage } from './stages/cut.ts';
import { finalCheckStage } from './stages/final-check.ts';
import { footageCheckStage, type FootageCheckResult } from './stages/footage-check.ts';
import { footageStage } from './stages/footage.ts';
import { renderStage } from './stages/render.ts';
import { scriptStage } from './stages/script.ts';
import type { ShortRequest, Stage, StageContext } from './stages/stage.ts';

const stages: Stage[] = [scriptStage, footageStage, footageCheckStage, cutStage, renderStage, finalCheckStage];
const DROPPED = 'dropped.json';

type Setup = Omit<StageContext, 'request' | 'folder' | 'spending'>;

/** Makes or carries on with one short, and returns its ID. */
export async function runShort(args: string[], setup: Setup, allStages: Stage[] = stages): Promise<string> {
  // Read before anything is made, so a missing cap stops the run at once.
  const cap = readCap(setup.env);
  const request = readRequest(args, setup);
  const folder = join(setup.workFolder, request.id);
  const spending = new Spending(join(folder, 'spend.json'), cap);
  setup.log(`Short: ${request.id}`);

  // An old pass must not outlive a run that drops the topic or stops before the final check.
  for (const { name, runsAgain } of allStages) if (runsAgain) rmSync(join(folder, `${name}.json`), { force: true });

  for (const stage of allStages) {
    const file = join(folder, `${stage.name}.json`);
    if (fileExists(file) && !stage.runsAgain) {
      setup.log(`${stage.name}: already done`);
    } else {
      try {
        saveJson(file, await stage.run({ ...setup, request, folder, spending }));
      } catch (error) {
        if (error instanceof TopicDropped) {
          saveJson(join(folder, DROPPED), { stage: stage.name, reason: error.message });
          throw error;
        }
        setup.log(`${stage.name}: failed. To carry on from here: npm run shorts -- --resume ${request.id}`);
        throw error;
      }
      setup.log(`${stage.name}: done, saved in ${file}`);
    }
    // At once, so no other short takes these clips if a later stage stops this run. Also when the
    // stage was already done, in case the last run stopped right here.
    if (stage === footageCheckStage) {
      const clips = readJson<FootageCheckResult>(file).shots.map(({ clip }) => clipKey(clip));
      markUsed(join(setup.workFolder, 'used-clips.json'), request, clips, setup.now);
    }
  }
  setup.log(`Spent so far: $${spending.total.toFixed(4)} of $${cap.toFixed(2)}`);
  return request.id;
}

function readRequest(args: string[], { workFolder, now }: Setup): ShortRequest {
  const options = readOptions(args);
  if (options.resume !== undefined) {
    if (options.mood !== undefined) throw new ShortsError('--mood only works when you start a short, not with --resume.');
    if (options.style !== undefined) throw new ShortsError('--style only works when you start a short, not with --resume.');
    if (options.count !== undefined) throw new ShortsError('--count only works when you start a short, not with --resume.');
    const file = join(workFolder, options.resume, 'request.json');
    if (!/^[a-z0-9-]+$/.test(options.resume) || !fileExists(file)) throw new ShortsError('There is no short with that ID.');
    if (fileExists(join(workFolder, options.resume, DROPPED))) {
      throw new ShortsError('That topic was dropped, so it can\'t be resumed. Start it again with --topic, or try another.');
    }
    return readJson(file);
  }
  const topic = options.topic?.trim();
  const city = options.city?.trim();
  if (!topic || !city) throw new ShortsError('Say what to make: --format quick --topic "…" --city "…", or --resume <short-id>.');
  if (options.format !== 'quick') throw new ShortsError('Only --format quick is built so far.');

  const mood = MOODS.find((one) => one === options.mood?.trim().toLowerCase()) ?? null;
  if (options.mood !== undefined && !mood) throw new ShortsError(`--mood has to be one of: ${MOODS.join(', ')}.`);

  const style = STYLES.find((one) => one === options.style?.trim().toLowerCase()) ?? null;
  if (options.style !== undefined && !style) throw new ShortsError(`--style has to be one of: ${STYLES.join(', ')}.`);

  const { min, max } = styles.ranking.shots;
  const count = options.count === undefined ? null : Number(options.count);
  if (count !== null && style !== 'ranking') throw new ShortsError('--count only works with --style ranking.');
  if (count !== null && !(Number.isInteger(count) && count >= min && count <= max)) throw new ShortsError(`--count has to be ${min} to ${max}.`);

  const request: ShortRequest = { id: newId(topic, workFolder, now), format: 'quick', topic, city, areaId: options.area ?? null, mood, style, count };
  mkdirSync(join(workFolder, request.id), { recursive: true });
  saveJson(join(workFolder, request.id, 'request.json'), request);
  return request;
}

function readOptions(args: string[]) {
  try {
    return parseArgs({
      args,
      options: {
        format: { type: 'string' },
        topic: { type: 'string' },
        city: { type: 'string' },
        area: { type: 'string' },
        mood: { type: 'string' },
        style: { type: 'string' },
        count: { type: 'string' },
        resume: { type: 'string' },
      },
    }).values;
  } catch (error) {
    throw new ShortsError((error as Error).message);
  }
}

/** The topic and the date, made before any call, so a short whose script failed can be resumed too. */
function newId(topic: string, workFolder: string, now: Date): string {
  const words = normalizeName(topic).replace(/[^a-z0-9]+/g, '-').slice(0, 50).replace(/^-+|-+$/g, '') || 'short';
  const pad = (part: number) => String(part).padStart(2, '0');
  const date = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
  const id = `${words}-${date}`;
  let free = id;
  for (let count = 2; fileExists(join(workFolder, free)); count += 1) free = `${id}-${count}`;
  return free;
}

if (import.meta.main) {
  try {
    await runShort(process.argv.slice(2), {
      workFolder: fileURLToPath(new URL('./work/', import.meta.url)),
      placesFolder: fileURLToPath(new URL('../places/work/', import.meta.url)),
      // Outside the repo, so every copy of it on this computer shares one count. Google's limit is for the key.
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
