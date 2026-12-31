// Sends one finished short to Mux, and leaves its clip waiting for review. It never makes a clip live.
//
//   npm run send -- <short-id>           to the private database on this computer
//   npm run send -- <short-id> --real    to the real one
//
// The clip's ID is worked out from the short's ID, and everything is saved before the file is sent. So
// a run that stops anywhere can be run again, and it carries on with the same clip.
//
// The places and the "check by eye" marks came later. `strae_shorts` gets its marks last, so a row with
// marks means the places are saved too, and one without them is an older short or a stopped run.
// The words on screen came later still, so a row can have marks and no words.

import { createHash } from 'node:crypto';
import { openAsBlob } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { isDeepStrictEqual, parseArgs } from 'node:util';

import type { Area } from '../places/clean.ts';
import { milesBetween } from '../../src/lib/cities/index.ts';
import { findByName } from '../../src/lib/cities/names.ts';
import type { ShortCredits } from '../../src/lib/shapes.ts';
import { cancelUpload, createUploadLink, findUpload, videoStatus, type MuxToken } from '../../supabase/functions/_shared/mux.ts';
import type { ClipStatus } from '../../supabase/functions/_shared/video-webhook.ts';
import { codeOf, connect } from '../video/database.ts';
import { video } from './config.ts';
import { printable, ShortsError } from './lib/errors.ts';
import { fileExists, readJson } from './lib/files.ts';
import { homeOf } from './lib/other-place.ts';
import { readPlaces, sightsOf } from './lib/places.ts';
import { readSetting } from './lib/settings.ts';
import { clipKey } from './lib/used-clips.ts';
import type { ShotList } from './schema.ts';
import type { ClipCredit } from './sources/source.ts';
import type { CutResult } from './stages/cut.ts';
import type { FootageCheckResult } from './stages/footage-check.ts';
import { BLOCKED, readFootageCheck, unprovenClips } from './stages/final-check.ts';
import type { RenderResult } from './stages/render.ts';
import type { ScriptResult } from './stages/script.ts';
import type { ShortRequest } from './stages/stage.ts';

const NEAR_MILES = 30;
const LOOK_EVERY_MS = 3000;
/** Three minutes. Mux needs well under one for a short. */
const LOOKS = 60;
/** When Mux is ready before we start waiting, its message is either seconds away or lost. */
const LOOKS_WHEN_READY = 5;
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
  /** `checkByEye` is for the reviewer, and is missing on shorts sent before it was saved. */
  footage: (ShortCredits['footage'][number] & Pick<ClipCredit, 'id'> & { license: string; checkByEye?: boolean })[];
  music_track_id: string;
  music_credit: ShortCredits['music'];
  /** For the reviewer, like `checkByEye`. Null on shorts sent before it was saved. */
  shown_words: string[] | null;
};
type NamedPlace = { overtureId: string; name: string; atSecond: number };
type ClipPlace = { clip_id: string; place_id: string; at_second: number; is_confirmed: true };

/** While a clip has one of these, a second run may add what is missing. After that a person has decided. */
const OPEN: readonly ClipStatus[] = ['uploading', 'processing', 'in-review'];

export async function sendShort(args: string[], { workFolder, placesFolder, env, log, wait }: Setup): Promise<void> {
  const { shortId, isReal } = readOptions(args);
  const short = readShort(workFolder, placesFolder, shortId);
  const database = openDatabase(env, isReal);
  const token: MuxToken = { id: readSetting(env, 'MUX_TOKEN_ID'), secret: readSetting(env, 'MUX_TOKEN_SECRET') };
  const id = clipIdFor(shortId);

  let link: { uploadId: string; url: string } | null = null;
  let clip = await database.findClip(id);
  if (clip) {
    log(`Clip: ${id}`);
    stopIfRefused(clip);
  }
  const saved = clip && (await database.findShort(id));
  if (saved) stopIfOther(saved, short.row);
  if (clip && !OPEN.includes(clip.status)) {
    log(`This short was already sent. Its clip is ${clip.status}, and nothing was changed.`);
    return;
  }
  // Before anything is saved or sent, so a place we don't have stops the short here.
  const places = saved && hasMarks(saved) ? [] : await placesOf(database, id, short);
  if (!clip) {
    // The upload ID is on the clip before the file is sent, so Mux's message always finds its clip.
    link = await createUploadLink(token);
    // The caption is a draft. Nobody can see it until the reviewer approves the clip with their own version.
    const isMine = await database.addClip({ id, source: 'strae-short', status: 'uploading', caption: short.caption, city_id: short.cityId, video_upload_id: link.uploadId });
    if (!isMine) throw new ShortsError('Another run is sending this short right now. Wait for it to finish.');
    clip = { status: 'uploading', status_reason: null, video_upload_id: link.uploadId, video_playback_id: null };
    log(`Clip: ${id}`);
  }
  const isAdded = await saveRecords(database, id, short.row, saved, places);

  if (clip.status !== 'uploading' && clip.status !== 'processing') {
    log(`This short was already sent. Its clip is ${clip.status}, and ${isAdded ? 'its missing records were added' : 'nothing was changed'}.`);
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
  const { shotList, places: scriptPlaces, style, caption } = readJson<ScriptResult>(join(folder, 'script.json'));
  const render = readJson<RenderResult>(join(folder, 'render.json'));
  const { file, credits, track } = render;
  if (!fileExists(join(folder, file))) throw new ShortsError('The finished video is missing from the folder of this short.');
  if (credits.hasAiVoice) throw new ShortsError('Shorts with a voice can\'t be sent yet.');
  const { area } = readPlaces(placesFolder, request.city, request.areaId);
  const checked = readFootageCheck(join(folder, 'footage-check.json'));
  const footage = credits.footage.map(({ id, author, url, license }) => ({ id, author, url, license }));
  if (footage.length === 0 || footage.some((credit) => Object.values(credit).some((value) => !value?.trim()))) {
    throw new ShortsError('A clip in this short has no author, link or license on record.');
  }
  if (footage.length !== checked.shots.length || footage.some(({ id }, i) => id !== checked.shots[i].clip.credit.id)) {
    throw new ShortsError('The video was made from other clips than the footage check has. Delete cut.json and render.json from the folder of this short, and resume it.');
  }
  // The final check's own rule, asked about one shot at a time.
  const [home, sights] = [homeOf(area, request.city), sightsOf(area)];
  const marked = footage.map((credit, i) => ({ ...credit, checkByEye: unprovenClips({ ...checked, shots: [checked.shots[i]] }, home, sights).length > 0 }));
  const nameOf = (id: string) => scriptPlaces.find((place) => place.id === id)?.name ?? id;
  // The switch says the city in its own words, so it has no label.
  const city = style === 'switch' ? null : (render.cityLabel ?? null);
  const words = shownWords(render.shown, city, checked.cityLabel?.onLast);
  const row: ShortRow = { shot_list: shotList, footage: marked, music_track_id: track.file, music_credit: credits.music, shown_words: words };
  return { file: join(folder, file), caption: caption ?? '', cityId: cityIdFor(request.city, area), areaId: area.id, places: namedPlaces(checked, readJson<CutResult>(join(folder, 'cut.json')), nameOf), row };
}

/** Every word on screen in order. The city is drawn above the words of the first shot, or of the last. */
export function shownWords(shown: RenderResult['shown'], city: string | null, isCityOnLast = false): string[] {
  const labeled = isCityOnLast ? shown.length - 1 : 0;
  const all = shown.flatMap(({ text }, i) => (i === labeled ? [city, text] : [text])).flatMap((text) => text?.trim() || []);
  return all.filter((text, i) => text !== all[i - 1]);
}

/** Each place once, with the second its first picture starts. The script can still have a place that the footage check could not confirm, so it is not asked. */
function namedPlaces({ shots }: FootageCheckResult, cut: CutResult, nameOf: (id: string) => string): NamedPlace[] {
  // The same comparison as in render.ts. An old cut would put a place at the wrong second.
  const ofShot = cut.shots.map(({ of }, i) => of ?? i);
  if ((cut.music === undefined && shots.length !== cut.shots.length) || cut.shots.some(({ clip }, i) => !shots[ofShot[i]] || clip !== clipKey(shots[ofShot[i]].clip))) {
    throw new ShortsError('The cut was made from other clips than the footage check has. Delete cut.json and render.json from the folder of this short, and resume it.');
  }
  const found = new Map<string, NamedPlace>();
  let frames = 0;
  for (const [i, picture] of cut.shots.entries()) {
    const { placeId } = shots[ofShot[i]];
    if (placeId !== null && !found.has(placeId)) found.set(placeId, { overtureId: placeId, name: nameOf(placeId), atSecond: frames / video.fps });
    frames += picture.frames;
  }
  return [...found.values()];
}

/** The best known city of that name near the area the short was made for. */
function cityIdFor(city: string, { west, south, east, north }: Area): number {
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

/** The places with our own IDs, or an error that says how to load the ones we don't have. */
async function placesOf(database: Database, clipId: string, { places, areaId }: { places: NamedPlace[]; areaId: string }): Promise<ClipPlace[]> {
  if (places.length === 0) return [];
  const ids = new Map((await database.findPlaces(places.map(({ overtureId }) => overtureId))).map((place) => [place.overture_id, place.id]));
  const missing = places.filter(({ overtureId }) => !ids.has(overtureId)).map(({ name }) => name);
  if (missing.length > 0) {
    throw new ShortsError(
      `The database does not have ${missing.join(' or ')}, which this short names. Nothing was sent. Run: npm run load -- ${areaId}\n` +
      'If it is still missing after that, it is not in our checked places: "npm run sights" took it out as a wrong copy, or a newer "npm run places" no longer has it. Make a new short then.',
    );
  }
  return places.map(({ overtureId, atSecond }) => ({ clip_id: clipId, place_id: ids.get(overtureId)!, at_second: atSecond, is_confirmed: true }));
}

const hasMarks = ({ footage }: ShortRow) => footage.every(({ checkByEye }) => checkByEye !== undefined);

function stopIfOther(saved: ShortRow, row: ShortRow): void {
  // Without the marks, because older shorts have none and our lists of cities can change.
  const plain = ({ footage, shown_words: _, ...rest }: ShortRow) => ({ ...rest, footage: footage.map(({ checkByEye: __, ...credit }) => credit) });
  const hasSameWords = saved.shown_words === null || isDeepStrictEqual(saved.shown_words, row.shown_words);
  if (hasSameWords && isDeepStrictEqual(plain(saved), plain(row))) return;
  throw new ShortsError('A clip with other footage, words or music was already sent under this ID. The short was made again since, or two shorts share the ID.');
}

/** Adds what a stopped run or an older version of this command left out, and says if there was anything. Nothing else is changed. */
async function saveRecords(database: Database, id: string, row: ShortRow, saved: ShortRow | null, places: ClipPlace[]): Promise<boolean> {
  if (!saved || !hasMarks(saved)) {
    let there = new Set((await database.findClipPlaces(id)).map(({ place_id }) => place_id));
    if (!saved && there.size > 0) {
      // Left by a run that stopped before it sent anything. The short may have been made again since.
      await database.removeClipPlaces(id);
      there = new Set();
    }
    const missing = places.filter(({ place_id }) => !there.has(place_id));
    if (missing.length > 0) await database.add('clip_places', missing);
    // Last, because its marks say that the places are saved.
    if (saved) await database.addToShort(id, { footage: row.footage, shown_words: row.shown_words });
    else await database.add('strae_shorts', { clip_id: id, ...row });
  } else if (saved.shown_words === null) {
    await database.addToShort(id, { shown_words: row.shown_words });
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
  return !saved || !hasMarks(saved) || saved.shown_words === null || licenses.length === 0;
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
  const { ask, rows } = connect(env, isReal);

  return {
    async findClip(id: string): Promise<Clip | null> {
      const found = await rows<Clip>('look for the clip', 'GET', `clips?id=eq.${id}&select=status,status_reason,video_upload_id,video_playback_id`);
      return found[0] ?? null;
    },
    /** False if the clip is already there. */
    async addClip(clip: { id: string; source: 'strae-short'; status: 'uploading'; caption: string; city_id: number; video_upload_id: string }): Promise<boolean> {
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
      const found = await rows<ShortRow>('look for the footage list', 'GET', `strae_shorts?clip_id=eq.${id}&select=shot_list,footage,music_track_id,music_credit,shown_words`);
      return found[0] ?? null;
    },
    findLicenses: (id: string) => rows<{ revoked_at: string | null }>('look for the license', 'GET', `licenses?clip_id=eq.${id}&select=revoked_at`),
    findPlaces: (overtureIds: string[]) =>
      rows<{ id: string; overture_id: string }>('look for the places', 'GET', `places?overture_id=in.(${encodeURIComponent(overtureIds.map((one) => `"${one}"`).join(','))})&select=id,overture_id`),
    findClipPlaces: (id: string) => rows<{ place_id: string }>('look for the places of the clip', 'GET', `clip_places?clip_id=eq.${id}&select=place_id`),
    async removeClipPlaces(id: string): Promise<void> {
      await rows('take off the places of a stopped run', 'DELETE', `clip_places?clip_id=eq.${id}&select=place_id`);
    },
    async addToShort(id: string, missing: Partial<Pick<ShortRow, 'footage' | 'shown_words'>>): Promise<void> {
      await rows('save what the reviewer needs', 'PATCH', `strae_shorts?clip_id=eq.${id}&select=clip_id`, missing);
    },
    /** One row, or several that are saved together or not at all. */
    async add(table: 'strae_shorts' | 'licenses' | 'clip_places', row: object): Promise<void> {
      await rows(`save to ${table}`, 'POST', table, row);
    },
  };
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
