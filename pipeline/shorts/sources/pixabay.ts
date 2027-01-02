// The only file that knows Pixabay. It turns a search into FoundClips, which any other source could
// give too. Pixabay's key goes in the web address, so an address is never printed, saved or put in
// an error. Rules we follow (https://pixabay.com/api/docs/): every search is kept for 24 hours, at
// most 100 requests a minute, and no mass downloads, so only a clip a short needs is downloaded.
//
// Pixabay's docs list no mark for AI-made videos, but on 2026-12-28 every real answer had one.

import { createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import { z } from 'zod';

import { footage, video } from '../config.ts';
import { ServiceError, ShortsError } from '../lib/errors.ts';
import { fileExists, readJson, saveJson } from '../lib/files.ts';
import { readSetting } from '../lib/settings.ts';
import type { FoundClip } from './source.ts';

const SEARCH_ADDRESS = 'https://pixabay.com/api/videos/';
const LICENSE = 'https://pixabay.com/service/license-summary/';

const File = z.object({ url: z.string(), width: z.number(), height: z.number(), size: z.number() });
const Answer = z.object({
  hits: z.array(
    z.object({
      id: z.number(),
      pageURL: z.url(),
      type: z.string(),
      duration: z.number(),
      videos: z.record(z.string(), File),
      user: z.string(),
      tags: z.string(),
      // Not in the docs, so they may be missing one day.
      isAiGenerated: z.boolean().optional(),
      noAiTraining: z.boolean().optional(),
      heading: z.string().optional(),
      description: z.string().optional(),
    }),
  ),
});
type Hit = z.infer<typeof Answer>['hits'][number];

export type Search = { env: NodeJS.ProcessEnv; fetch: typeof fetch; cacheFolder: string; now: Date };

/** Real footage sharp enough to fill a phone screen, in Pixabay's own order. */
export async function searchPixabay(query: string, search: Search): Promise<FoundClip[]> {
  const params = new URLSearchParams({
    q: query,
    video_type: 'film',
    safesearch: 'true',
    min_height: String(video.height),
    per_page: String(footage.resultsPerSearch),
  });
  return (await savedOrNew(SEARCH_ADDRESS, params, Answer, search)).hits.flatMap((hit) => toClip(hit) ?? []);
}

/** One search of Pixabay, or its saved answer. The photo builder in pipeline/photos/ uses it too. */
export async function savedOrNew<T>(searchAddress: string, params: URLSearchParams, shape: z.ZodType<T>, { env, fetch, cacheFolder, now }: Search): Promise<T> {
  // Named after the search without the key.
  const file = join(cacheFolder, `pixabay-${createHash('sha256').update(params.toString()).digest('hex').slice(0, 24)}.json`);
  if (fileExists(file)) {
    const saved = readJson<{ savedAt: string; answer: unknown }>(file);
    const age = now.getTime() - new Date(saved.savedAt).getTime();
    if (age >= 0 && age < footage.keepSearchHours * 3_600_000) {
      // One saved before this code changed may not fit any more. Then it is asked again.
      const parsed = shape.safeParse(saved.answer);
      if (parsed.success) return parsed.data;
    }
  }

  const key = readSetting(env, 'PIXABAY_API_KEY');
  let answer: unknown;
  try {
    const response = await fetch(`${searchAddress}?${params}&key=${encodeURIComponent(key)}`, {
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) throw new ServiceError('Pixabay', response.status);
    answer = await response.json();
  } catch (error) {
    // The original error could hold the address, and so the key.
    throw error instanceof ServiceError ? error : new ServiceError('Pixabay', undefined);
  }
  const parsed = shape.safeParse(answer);
  if (!parsed.success) throw new ShortsError("Pixabay's answer has changed shape, so sources/pixabay.ts needs an update.");
  mkdirSync(cacheFolder, { recursive: true });
  saveJson(file, { query: params.get('q'), savedAt: now.toISOString(), answer });
  return parsed.data;
}

function toClip(hit: Hit): FoundClip | null {
  // Pixabay gives an empty address for a size it doesn't have. The smallest that is sharp enough saves time.
  const file = Object.values(hit.videos)
    .filter(({ url, width, height }) => url !== '' && width >= video.width && height >= video.height)
    .sort((a, b) => a.width * a.height - b.width * b.height)[0];
  // No AI-made video (PRD rule 9).
  if (!file || hit.type !== 'film' || hit.isAiGenerated) return null;
  return {
    source: 'pixabay',
    credit: { id: String(hit.id), author: hit.user, url: hit.pageURL },
    license: LICENSE,
    seconds: hit.duration,
    about: [hit.heading, hit.tags, hit.description].filter(Boolean).join('. '),
    // If Pixabay ever stops saying, we can't tell, so the answer is no.
    noAiTraining: hit.noAiTraining ?? true,
    file: { url: file.url, width: file.width, height: file.height, bytes: file.size },
  };
}
