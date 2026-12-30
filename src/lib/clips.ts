// Reads whole clips by ID, for every file in src/lib/data/ that shows some.
import { ask, myId } from './request';
import { CITY, PERSON, PLACE, toCity, toPerson, toPlaceOr18Plus } from './rows';
import { DataError, type Clip, type ClipAuthor, type ShortCredits } from './shapes';
import { supabase } from './supabase';
import { getClipPictures } from './video';

/** In the order the IDs came, up to 100. Leaves out any the reader may not see, or that were taken down. */
export async function readClips(clipIds: string[]): Promise<Clip[]> {
  if (clipIds.length === 0) return [];
  const me = await myId();
  const [rows, liked, followed, credits, pictures] = await Promise.all([
    ask(
      supabase
        .from('clips')
        .select(
          `id, source, caption, duration_seconds, video_playback_id, like_count, city:cities(${CITY}), uploader:people!clips_uploader_id_fkey(${PERSON}, has_creator_badge), places:clip_places(at_second, place:places(${PLACE}))`,
        )
        .in('id', clipIds)
        .eq('status', 'live')
        .order('at_second', { referencedTable: 'places' }),
    ),
    ask(
      supabase.from('interactions').select('clip_id').eq('user_id', me).in('clip_id', clipIds).not('liked_at', 'is', null),
    ),
    ask(supabase.from('follows').select('creator_id').eq('user_id', me)),
    ask(supabase.rpc('get_short_credits', { clip_ids: clipIds })),
    // Clips without their pictures are still worth showing.
    getClipPictures(clipIds).catch((error: unknown): Record<string, string> => {
      console.warn('Clip pictures did not load:', error instanceof DataError ? error.reason : 'unknown');
      return {};
    }),
  ]);
  const likedIds = new Set(liked.map((row) => row.clip_id));
  const followedIds = new Set(followed.map((row) => row.creator_id));
  const creditsById = new Map(
    credits.map((row): [string, ShortCredits] => [
      row.clip_id,
      // The builder saves an author and a link for each piece (C2).
      { footage: row.footage as ShortCredits['footage'], music: row.music, hasAiVoice: row.has_ai_voice },
    ]),
  );

  const clips = new Map(
    rows.flatMap((row): [string, Clip][] => {
      // The database lets no clip go live without these three.
      if (!row.city || row.duration_seconds === null || row.video_playback_id === null) return [];
      let author: ClipAuthor;
      if (row.source === 'strae-short') {
        author = { kind: 'strae', credits: creditsById.get(row.id) ?? { footage: [], music: null, hasAiVoice: false } };
      } else {
        if (!row.uploader) return [];
        const person = toPerson(row.uploader);
        author = {
          kind: 'person',
          person,
          hasCreatorBadge: row.uploader.has_creator_badge ?? false,
          isFollowed: followedIds.has(person.id),
        };
      }
      const clip: Clip = {
        id: row.id,
        author,
        caption: row.caption,
        city: toCity(row.city),
        places: row.places.flatMap(({ at_second: atSecond, place: placeRow }) => {
          const place = toPlaceOr18Plus(placeRow);
          return place ? [{ place, atSecond }] : [];
        }),
        durationSeconds: row.duration_seconds,
        videoId: row.video_playback_id,
        poster: pictures[row.id] ? { url: pictures[row.id], credit: null } : null,
        likeCount: row.like_count,
        // Views come with watch events (C6).
        viewCount: 0,
        isLiked: likedIds.has(row.id),
      };
      return [[row.id, clip]];
    }),
  );
  return clipIds.flatMap((id) => clips.get(id) ?? []);
}
