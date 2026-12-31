// Cleans up after clips: uploads nobody finished, clips their uploader deleted, videos of the wrong
// length, videos of shorts a person rejected, and every file at Mux that belonged to a deleted clip.
//
//   npm run clean                       lists what it would delete in the private database on this computer
//   npm run clean -- --delete           deletes it
//   npm run clean -- --real [--delete]  the same for the real one
//
// It only knows files from our own database. It never asks Mux for its list of videos, because a private
// copy and the real project can share one Mux account, and would then delete each other's.

import { parseArgs } from 'node:util';

import { deleteFile, type ListedFile } from '../../supabase/functions/_shared/delete-file.ts';
import type { MuxToken } from '../../supabase/functions/_shared/mux.ts';
import { wrongLength } from '../../supabase/functions/_shared/video-webhook.ts';
import { printable, ShortsError } from '../shorts/lib/errors.ts';
import { readSetting } from '../shorts/lib/settings.ts';
import { connect } from './database.ts';

/** As many rows as the database gives at once. What is left waits for the next run. */
const MAX_ROWS = 1000;

type Setup = { env: NodeJS.ProcessEnv; log: (line: string) => void; now?: Date };
type RejectedClip = { id: string; video_upload_id: string | null; video_asset_id: string; created_at: string };

export async function clean(args: string[], { env, log, now = new Date() }: Setup): Promise<void> {
  const { isReal, isDelete } = readOptions(args);
  const { rows } = connect(env, isReal);
  const token: MuxToken = { id: readSetting(env, 'MUX_TOKEN_ID'), secret: readSetting(env, 'MUX_TOKEN_SECRET') };
  let failures = 0;
  /** One file Mux won't delete must not keep the others from being deleted. */
  async function attempt(what: string, work: () => Promise<string>): Promise<void> {
    try {
      log(`${what}: ${isDelete ? await work() : 'would be deleted'}`);
    } catch (error) {
      failures += 1;
      log(`${what}: failed. ${error instanceof Error ? printable(new ShortsError(error.message), env) : 'Unknown problem'}`);
    }
  }

  // First, because deleting these adds their files to the list below.
  const old = await rows<{ clip_id: string; why: string }>('look for old clips', 'POST', 'rpc/clear_old_clips', { for_real: isDelete });
  for (const { clip_id: id, why } of old) log(`Clip ${id}, ${why}: ${isDelete ? 'deleted' : 'would be deleted, with its file'}`);

  const hasVideo = 'status=eq.rejected&video_asset_id=not.is.null';
  // Someone's own upload is only cleaned up after our length check. One that a person rejected is left alone.
  const searches = [
    { why: 'wrong length', filter: `${hasVideo}&status_reason=eq.${encodeURIComponent(wrongLength)}&reviewed_at=is.null&source=neq.strae-short` },
    // Only the review sets reviewed_at. We still have the short itself, so its video is no loss.
    { why: 'a short that was rejected', filter: `${hasVideo}&reviewed_at=not.is.null&source=eq.strae-short` },
  ];
  let rejected = 0;
  for (const { why, filter } of searches) {
    const clips = await rows<RejectedClip>('look for rejected clips', 'GET',
      `clips?${filter}&select=id,video_upload_id,video_asset_id,created_at&order=created_at&limit=${MAX_ROWS}`);
    rejected += clips.length;
    for (const { id, created_at: listed_at, ...file } of clips) {
      await attempt(`File of clip ${id}, ${why}`, async () => {
        await deleteFile(token, { ...file, listed_at }, now);
        // Without its IDs the clip isn't found here again. The upload ID stays, so it can still be traced.
        await rows('forget a deleted file', 'PATCH', `clips?id=eq.${id}&${filter}&select=id`, { video_asset_id: null, video_playback_id: null });
        return 'deleted. The clip and its reason stay';
      });
    }
  }

  const files = await rows<ListedFile>('read the list of files', 'GET', `files_to_delete?select=*&order=listed_at&limit=${MAX_ROWS}`);
  for (const file of files) {
    await attempt(`File ${file.id} of a deleted clip`, async () => {
      if (!(await deleteFile(token, file, now))) return 'nothing has arrived yet. It stays on the list until its upload link has ended';
      await rows('take a file off the list', 'DELETE', `files_to_delete?id=eq.${file.id}&select=id`);
      return 'gone';
    });
  }

  if (old.length + rejected + files.length === 0) log('Nothing to clean up.');
  else if (!isDelete) log('Nothing was deleted. Add --delete to do it.');
  if (failures > 0) throw new ShortsError(`${failures} could not be finished. Nothing is lost: run it again later.`);
}

function readOptions(args: string[]): { isReal: boolean; isDelete: boolean } {
  try {
    const { values } = parseArgs({ args, options: { real: { type: 'boolean', default: false }, delete: { type: 'boolean', default: false } } });
    return { isReal: values.real, isDelete: values.delete };
  } catch {
    throw new ShortsError('Use it like this: npm run clean, npm run clean -- --delete, and --real for the real project.');
  }
}

if (import.meta.main) {
  try {
    await clean(process.argv.slice(2), { env: process.env, log: console.log });
  } catch (error) {
    console.error(printable(error, process.env));
    process.exitCode = 1;
  }
}
