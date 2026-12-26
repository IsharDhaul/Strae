// Clips, and what the user does with them. Sample data until C6 makes it real. The order comes
// from taste and clip quality only, never from money (PRD rule 1).

import type { Clip, FeedSource, Page, WatchEvent } from '../shapes';
import { state } from '../sample/state';
import { found, onePage, respond } from '../sample/tools';

/** One function for every full-screen feed: For You, Following, and those of a city, country, place or creator. */
export async function getFeed(source: FeedSource, cursor: string | null = null): Promise<Page<Clip>> {
  return respond(onePage(state.clips.filter((clip) => !isBlocked(clip) && belongsTo(clip, source))));
}

export async function getClip(clipId: string): Promise<Clip> {
  return respond(found(state.clips.find((clip) => clip.id === clipId)));
}

/** A like is the one action on a clip that feeds the plan. */
export async function setLiked(clipId: string, isLiked: boolean): Promise<void> {
  state.clips = state.clips.map((clip) =>
    clip.id === clipId && clip.isLiked !== isLiked
      ? { ...clip, isLiked, likeCount: clip.likeCount + (isLiked ? 1 : -1) }
      : clip,
  );
  return respond(undefined);
}

export async function markNotInterested(clipId: string): Promise<void> {
  state.clips = state.clips.filter((clip) => clip.id !== clipId);
  return respond(undefined);
}

/** Watches and skips, sent a few at a time. */
export async function recordWatches(watches: WatchEvent[]): Promise<void> {
  return respond(undefined);
}

/** The link behind Share and Copy link. `share` also counts towards taste. */
export async function getClipLink(clipId: string, reason: 'share' | 'copy'): Promise<{ url: string }> {
  return respond({ url: `https://example.com/sample-clip/${clipId}` });
}

/** "This isn't that place", for one place in a clip. */
export async function flagWrongPlace(clipId: string, placeId: string): Promise<void> {
  return respond(undefined);
}

function belongsTo(clip: Clip, source: FeedSource): boolean {
  const { author } = clip;
  switch (source.kind) {
    case 'for-you':
      return true;
    case 'following':
      return author.kind === 'person' && author.isFollowed;
    case 'city':
      return clip.city.id === source.cityId;
    case 'place':
      return clip.places.some(({ place }) => place.id === source.placeId);
    case 'country':
      return clip.city.countryCode === source.countryCode;
    case 'creator':
      return author.kind === 'person' && author.person.id === source.personId;
  }
}

function isBlocked({ author }: Clip): boolean {
  return author.kind === 'person' && state.blocked.some((person) => person.id === author.person.id);
}
