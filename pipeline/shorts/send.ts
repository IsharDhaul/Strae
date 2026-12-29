// Sends one finished short to Mux, and leaves its clip waiting for review. It never makes a clip live.
//
//   npm run send -- <short-id>           to the private database on this computer
//   npm run send -- <short-id> --real    to the real one
//
// The clip's ID is worked out from the short's ID, and everything is saved before the file is sent. So
// a run that stops anywhere can be run again, and it carries on with the same clip.

import { createHash } from 'node:crypto';
import { openAsBlob } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { isDeepStrictEqual, parseArgs } from 'node:util';

import { milesBetween } from '../../src/lib/cities/index.ts';
import { findByName } from '../../src/lib/cities/names.ts';
import type { ShortCredits } from '../../src/lib/shapes.ts';
import { cancelUpload, createUploadLink, findUpload, videoStatus, type MuxToken } from '../../supabase/functions/_shared/mux.ts';
import type { ClipStatus } from '../../supabase/functions/_shared/video-webhook.ts';
import { printable, ShortsError } from './lib/errors.ts';
import { fileExists, readJson } from './lib/files.ts';
import { readPlaces } from './lib/places.ts';
import { readSetting } from './lib/settings.ts';
import type { ShotList } from './schema.ts';
import type { ClipCredit } from './sources/source.ts';
import { BLOCKED } from './stages/final-check.ts';
import type { RenderResult } from './stages/render.ts';
import type { ScriptResult } from './stages/script.ts';
import type { ShortRequest } from './stages/stage.ts';

const NEAR_MILES = 30;
const LOOK_EVERY_MS = 3000;
/** Three minutes. Mux needs well under one for a short. */
const LOOKS = 60;
/** When Mux is ready before we start waiting, its message is either seconds away or lost. */
const LOOKS_WHEN_READY = 5;
const DATABASE_WAIT_MS = 20_000;
const SEND_WAIT_MS = 10 * 60_000;

type Setup = {
  workFolder: string;
  placesFolder: string;
  env: NodeJS.ProcessEnv;
  log: (line: string) => void;
  wait: (ms: number) => Promise<unknown>;
};

type Clip = { status: ClipStatus; status_reason: string | null; video_upload_id: string | null; video_playback_id: string | null };

/** The `strae_shorts` row. The app reads `footage`, so it has to hold what `ShortCredits` needs. */
type ShortRow = {
  shot_list: ShotList;
  footage: (ShortCredits['footage'][number] & Pick<ClipCredit, 'id'> & { license: string })[];
  music_track_id: string;
  music_credit: ShortCredits['music'];
};

export async function sendShort(args: string[], { workFolder, placesFolder, env, log, wait }: Setup): Promise<void> {
  const { shortId, isReal } = readOptions(args);
  const short = readShort(workFolder, placesFolder, shortId);
  const database = openDatabase(env, isReal);
  const token: MuxToken = { id: readSetting(env, 'MUX_TOKEN_ID'), secret: readSetting(env, 'MUX_TOKEN_SECRET') };
  const id = clipIdFor(shortId);

  let link: { uploadId: string; url: string } | null = null;
  let clip = await database.findClip(id);
  if (!clip) {
    // The upload ID is on the clip before the file is sent, so Mux's message always finds its clip.
    link = await createUploadLink(token);
    const isMine = await database.addClip({ id, source: 'strae-short', status: 'uploading', city_id: short.cityId, video_upload_id: link.uploadId });
    if (!isMine) throw new ShortsError('Another run is sending this short right now. Wait for it to finish.');
    clip = { status: 'uploading', status_reason: null, video_upload_id: link.uploadId, video_playback_id: null };
  }
  log(`Clip: ${id}`);
  stopIfRefused(clip);
  await saveRecords(database, id, short);

  if (clip.status !== 'uploading' && clip.status !== 'processing') {
    log(`This short was already sent. Its clip is ${clip.status}, and nothing was changed.`);
    return;
  }

  let uploadId = clip.video_upload_id;
  let looks = LOOKS;
  if (!link && !clip.video_playback_id) {
    const upload = uploadId ? await findUpload(token, uploadId) : null;
    if (upload?.videoId) {
      log('Mux already has the file, so it is not sent again.');
      if ((await videoStatus(token, upload.videoId)) !== 'preparing') looks = LOOKS_WHEN_READY;
    } else if (!upload?.isWaiting || (await cancelUpload(token, uploadId!))) {
      // The old link is ended first, so a file still on its way to it can't become a second video.
      link = await createUploadLink(token);
      if (!(await database.changeUpload(id, uploadId, link.uploadId))) {
        throw new ShortsError('The clip changed while this was running. Run it again to carry on.');
      }
      log('The last run stopped before Mux had the file, so it is sent again.');
    }
  }
  if (link) {
    uploadId = link.uploadId;
    await sendFile(link.url, short.file);
    log('Mux has the file.');
  }

  log('Waiting for the video to be ready.');
  for (let look = 0; look < looks; look += 1) {
    if (look > 0) await wait(LOOK_EVERY_MS);
    const now = await database.findClip(id);
    if (!now) throw new ShortsError('The clip was deleted while this was running.');
    stopIfRefused(now);
    if (now.status !== 'uploading' && now.video_playback_id && (now.status !== 'processing' || (await database.moveToReview(id)))) {
      log('Done. The clip is waiting for review.');
      return;
    }
  }
  throw new ShortsError(await whyNotReady(token, uploadId));
}

/** Everything the clip needs, or an error that says why this short may not be sent. */
function readShort(workFolder: string, placesFolder: string, shortId: string) {
  const folder = join(workFolder, shortId);
  if (!/^[a-z0-9-]+$/.test(shortId) || !fileExists(join(folder, 'request.json'))) throw new ShortsError('There is no short with that ID.');
  if (fileExists(join(folder, BLOCKED))) throw new ShortsError(`This short must not go out: its folder has a ${BLOCKED}.`);
  if (!fileExists(join(folder, 'final-check.json'))) throw new ShortsError('This short has not passed the final check, so it can\'t be sent.');

  const request = readJson<ShortRequest>(join(folder, 'request.json'));
  const { shotList } = readJson<ScriptResult>(join(folder, 'script.json'));
  const { file, credits, track } = readJson<RenderResult>(join(folder, 'render.json'));
  if (!fileExists(join(folder, file))) throw new ShortsError('The finished video is missing from the folder of this short.');
  if (credits.hasAiVoice) throw new ShortsError('Shorts with a voice can\'t be sent yet.');
  const footage = credits.footage.map(({ id, author, url, license }) => ({ id, author, url, license }));
  if (footage.length === 0 || footage.some((credit) => Object.values(credit).some((value) => !value?.trim()))) {
    throw new ShortsError('A clip in this short has no author, link or license on record.');
  }
  const row: ShortRow = { shot_list: shotList, footage, music_track_id: track.file, music_credit: credits.music };
  return { file: join(folder, file), cityId: cityIdFor(request, placesFolder), row };
}

/** The best known city of that name near the area the short was made for. */
function cityIdFor({ city, areaId }: ShortRequest, placesFolder: string): number {
  const { west, south, east, north } = readPlaces(placesFolder, city, areaId).area;
  const middle = { latitude: (south + north) / 2, longitude: (west + east) / 2 };
  for (const match of findByName(city)) {
    if (match.kind === 'city' && milesBetween(match.city, middle) <= NEAR_MILES) return match.city.id;
  }
  throw new ShortsError('The city of this short is not in our city list, near the area it was made for.');
}

/** The same short always gets the same ID, so the database itself refuses a second clip for it. */
export function clipIdFor(shortId: string): string {
  const hash = createHash('sha256').update(`strae-short:${shortId}`).digest('hex');
  // Version 8 is the kind of UUID whose content is up to us.
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-8${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

/** Adds what a stopped run left out. Nothing that is already saved is changed. */
async function saveRecords(database: Database, id: string, { row }: { row: ShortRow }): Promise<void> {
  const saved = await database.findShort(id);
  if (!saved) await database.add('strae_shorts', { clip_id: id, ...row });
  else if (!isDeepStrictEqual(saved, row)) {
    throw new ShortsError('A clip with other footage, words or music was already sent under this ID. The short was made again since, or two shorts share the ID.');
  }

  const licenses = await database.findLicenses(id);
  if (licenses.length === 0) {
    await database.add('licenses', {
      kind: 'stock',
      clip_id: id,
      terms_version: [...new Set(row.footage.map(({ license }) => license))].join(' '),
      // The license outlives the clip and its footage list, so it says itself what it covers.
      proof_method: `Short ${row.shot_list.id}, footage: ${row.footage.map(({ url }) => url).join(' ')}`,
    });
  } else if (licenses.every(({ revoked_at }) => revoked_at !== null)) {
    throw new ShortsError('The license of this clip was ended, so it can\'t be sent.');
  }
}

function stopIfRefused({ status, status_reason }: Clip): void {
  if (status !== 'rejected' && status !== 'removed') return;
  throw new ShortsError(`This clip was ${status}, so it is not sent. Reason on record: ${status_reason ?? 'none'}`);
}

async function sendFile(url: string, file: string): Promise<void> {
  const body = await openAsBlob(file, { type: 'video/mp4' });
  // The error of a failed request can hold the link, and anyone with the link can send a file to it.
  const answer = await fetch(url, { method: 'PUT', body, signal: AbortSignal.timeout(SEND_WAIT_MS) }).catch(() => null);
  if (!answer?.ok) {
    throw new ShortsError(`The file did not reach Mux (${answer ? `error ${answer.status}` : 'no answer'}). Run it again to carry on.`);
  }
}

async function whyNotReady(token: MuxToken, uploadId: string | null): Promise<string> {
  const upload = uploadId ? await findUpload(token, uploadId) : null;
  const status = upload?.videoId ? await videoStatus(token, upload.videoId) : 'preparing';
  if (status === 'preparing') return 'Mux is still working on the video. Run it again in a few minutes to carry on.';
  const news = status === 'ready' ? 'Mux has the video ready' : 'Mux could not read the video';
  return `${news}, but its message has not reached the database, so the clip is still uploading. Running this again won't fix that. See "If a clip is stuck" in pipeline/README.md.`;
}

type Database = ReturnType<typeof openDatabase>;

/** The few things this command does in the database. The secret key skips every access rule, so it only runs here. */
function openDatabase(env: NodeJS.ProcessEnv, isReal: boolean) {
  const address = URL.parse(readSetting(env, 'EXPO_PUBLIC_SUPABASE_URL'));
  const secretKey = readSetting(env, 'SUPABASE_SECRET_KEY');
  if (!address || !/^https?:$/.test(address.protocol)) {
    throw new ShortsError('EXPO_PUBLIC_SUPABASE_URL in .env has to be a web address. For the private database that is http://127.0.0.1:54321, not the one starting with postgresql.');
  }
  const isLocal = ['127.0.0.1', 'localhost', '[::1]'].includes(address.hostname);
  if (!isLocal && !isReal) throw new ShortsError('.env does not point to a database on this computer. Nothing was sent. The real one needs --real.');
  if (isLocal && isReal) throw new ShortsError('.env points to a database on this computer, so leave out --real.');

  async function ask(what: string, method: string, path: string, body?: object): Promise<Response> {
    const answer = await fetch(new URL(`/rest/v1/${path}`, address!), {
      method,
      headers: { apikey: secretKey, 'Content-Type': 'application/json', Prefer: 'return=representation' },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(DATABASE_WAIT_MS),
    }).catch(() => null);
    if (!answer) throw new ShortsError(`Could not ${what}: the database can't be reached.`);
    if (answer.ok || answer.status === 409) return answer;
    throw new ShortsError(`Could not ${what}: ${await codeOf(answer)}`);
  }
  async function rows<T>(what: string, method: string, path: string, body?: object): Promise<T[]> {
    const answer = await ask(what, method, path, body);
    if (!answer.ok) throw new ShortsError(`Could not ${what}: ${await codeOf(answer)}`);
    return (await answer.json()) as T[];
  }

  return {
    async findClip(id: string): Promise<Clip | null> {
      const found = await rows<Clip>('look for the clip', 'GET', `clips?id=eq.${id}&select=status,status_reason,video_upload_id,video_playback_id`);
      return found[0] ?? null;
    },
    /** False if the clip is already there. */
    async addClip(clip: { id: string; source: 'strae-short'; status: 'uploading'; city_id: number; video_upload_id: string }): Promise<boolean> {
      const answer = await ask('save the clip', 'POST', 'clips', clip);
      if (answer.ok) return true;
      const code = await codeOf(answer);
      if (code === '23505') return false;
      if (code === '23503') throw new ShortsError('The database does not have the city of this short. Run: npm run load -- --cities-only');
      throw new ShortsError(`Could not save the clip: ${code}`);
    },
    /** False if the clip moved on since it was read. */
    async changeUpload(id: string, from: string | null, to: string): Promise<boolean> {
      const same = from === null ? 'is.null' : `eq.${encodeURIComponent(from)}`;
      const path = `clips?id=eq.${id}&status=eq.uploading&video_playback_id=is.null&video_upload_id=${same}&select=id`;
      return (await rows('save the new upload', 'PATCH', path, { video_upload_id: to })).length > 0;
    },
    async moveToReview(id: string): Promise<boolean> {
      const path = `clips?id=eq.${id}&status=eq.processing&video_playback_id=not.is.null&select=id`;
      return (await rows('move the clip to review', 'PATCH', path, { status: 'in-review' })).length > 0;
    },
    async findShort(id: string): Promise<ShortRow | null> {
      const found = await rows<ShortRow>('look for the footage list', 'GET', `strae_shorts?clip_id=eq.${id}&select=shot_list,footage,music_track_id,music_credit`);
      return found[0] ?? null;
    },
    findLicenses: (id: string) => rows<{ revoked_at: string | null }>('look for the license', 'GET', `licenses?clip_id=eq.${id}&select=revoked_at`),
    async add(table: 'strae_shorts' | 'licenses', row: object): Promise<void> {
      await rows(`save to ${table}`, 'POST', table, row);
    },
  };
}

/** Only the code, because the rest of the answer can repeat what we sent. */
async function codeOf(answer: Response): Promise<string> {
  const body = (await answer.json().catch(() => null)) as { code?: string } | null;
  return body?.code ?? `error ${answer.status}`;
}

function readOptions(args: string[]): { shortId: string; isReal: boolean } {
  try {
    const { values, positionals } = parseArgs({ args, options: { real: { type: 'boolean', default: false } }, allowPositionals: true });
    if (positionals.length === 1) return { shortId: positionals[0], isReal: values.real };
  } catch {
    // The message below says it better than Node does.
  }
  throw new ShortsError('Say which short to send: npm run send -- <short-id>');
}

if (import.meta.main) {
  try {
    await sendShort(process.argv.slice(2), {
      workFolder: fileURLToPath(new URL('./work/', import.meta.url)),
      placesFolder: fileURLToPath(new URL('../places/work/', import.meta.url)),
      env: process.env,
      log: console.log,
      wait: sleep,
    });
  } catch (error) {
    console.error(printable(error, process.env));
    process.exitCode = 1;
  }
}
