// Searches Pixabay for photos. The saving for 24 hours, the limits and hiding the key are the shorts
// builder's. Pixabay documents no marks for AI-made photos or "no AI training", but its video answers
// have them without documenting them. A photo with no mark for training is treated as a no.

import { z } from 'zod';

import { footage } from '../shorts/config.ts';
import { savedOrNew, type Search } from '../shorts/sources/pixabay.ts';
import type { FoundClip } from '../shorts/sources/source.ts';
import { photos } from './config.ts';

const SEARCH_ADDRESS = 'https://pixabay.com/api/';
const LICENSE = 'https://pixabay.com/service/license-summary/';

const Answer = z.object({
  hits: z.array(
    z.object({
      id: z.number(),
      pageURL: z.url({ protocol: /^https$/ }),
      type: z.string(),
      tags: z.string(),
      largeImageURL: z.string(),
      imageWidth: z.number(),
      imageHeight: z.number(),
      user: z.string(),
      isAiGenerated: z.boolean().optional(),
      noAiTraining: z.boolean().optional(),
      heading: z.string().optional(),
      description: z.string().optional(),
    }),
  ),
});
type Hit = z.infer<typeof Answer>['hits'][number];

export type FoundPhoto = Omit<FoundClip, 'seconds' | 'file'> & { file: { url: string; width: number; height: number } };

/** Real photos sharp enough for a place page, in Pixabay's own order. */
export async function searchPhotos(query: string, orientation: 'vertical' | 'horizontal', search: Search): Promise<FoundPhoto[]> {
  const params = new URLSearchParams({ q: query, image_type: 'photo', orientation, safesearch: 'true', per_page: String(footage.resultsPerSearch) });
  return (await savedOrNew(SEARCH_ADDRESS, params, Answer, search)).hits.flatMap((hit) => toPhoto(hit) ?? []);
}

function toPhoto(hit: Hit): FoundPhoto | null {
  const scale = photos.longSide / Math.max(hit.imageWidth, hit.imageHeight);
  // No AI-made pictures (PRD rule 9). A PNG on Pixabay is mostly a cut-out.
  if (scale > 1 || hit.type !== 'photo' || hit.isAiGenerated || !/\.jpe?g$/i.test(hit.largeImageURL)) return null;
  return {
    source: 'pixabay',
    credit: { id: String(hit.id), author: hit.user, url: hit.pageURL },
    license: LICENSE,
    about: [hit.heading, hit.tags, hit.description].filter(Boolean).join('. '),
    noAiTraining: hit.noAiTraining ?? true,
    file: { url: hit.largeImageURL, width: Math.round(hit.imageWidth * scale), height: Math.round(hit.imageHeight * scale) },
  };
}
