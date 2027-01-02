// Likes and follows made on this phone since the clips were read. A clip can be on screen in two
// places, such as For You and its creator's page, and both have to show the same heart.

import { useSyncExternalStore } from 'react';

import { creatorSourceFor } from '@/components/friends/creator-source';
import { setLiked } from '@/lib/data/feed';
import type { Clip } from '@/lib/shapes';

type Changes = { liked: Record<string, boolean>; followed: Record<string, boolean> };

let changes: Changes = { liked: {}, followed: {} };
const listeners = new Set<() => void>();

function change(kind: keyof Changes, id: string, value: boolean) {
  changes = { ...changes, [kind]: { ...changes[kind], [id]: value } };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useClipChanges(): Changes {
  return useSyncExternalStore(subscribe, () => changes, () => changes);
}

export function withChanges(clip: Clip, { liked, followed }: Changes): Clip {
  const { author } = clip;
  const isLiked = liked[clip.id] ?? clip.isLiked;
  return {
    ...clip,
    isLiked,
    likeCount: clip.likeCount + Number(isLiked) - Number(clip.isLiked),
    author:
      author.kind === 'person' ? { ...author, isFollowed: followed[author.person.id] ?? author.isFollowed } : author,
  };
}

/** Shows at once, and goes back if it didn't save. */
export async function like(clipId: string, isLiked: boolean): Promise<void> {
  change('liked', clipId, isLiked);
  try {
    await setLiked(clipId, isLiked);
  } catch (error) {
    change('liked', clipId, !isLiked);
    throw error;
  }
}

export async function follow(personId: string, isFollowed: boolean): Promise<void> {
  change('followed', personId, isFollowed);
  try {
    // The people in the sample clips are made up, so their follows are kept with the samples.
    await creatorSourceFor(personId).setFollowing(personId, isFollowed);
  } catch (error) {
    change('followed', personId, !isFollowed);
    throw error;
  }
}
