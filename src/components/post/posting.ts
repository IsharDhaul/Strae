// Sends clips one after another. It lives outside the screens, so posting carries on wherever the
// user goes next. src/lib/data/uploads.ts is still sample data, so nothing leaves the phone yet.

import { useSyncExternalStore } from 'react';

import { postUpload, uploadVideo } from '@/lib/data/uploads';

import { secondInClip, type Draft } from './drafts';
import { playableUri } from './library';

export type Posting = {
  kind: 'idle' | 'posting' | 'failed' | 'posted';
  /** Which clip is being sent, from 1. */
  current: number;
  total: number;
  /** How much of that clip has gone, 0 to 1. */
  share: number;
};

const idle: Posting = { kind: 'idle', current: 0, total: 0, share: 0 };

let posting = idle;
let queue: Draft[] = [];
/** Set when a clip has arrived but its details have not, so a retry doesn't send the video twice. */
let arrived: { draft: Draft; uploadId: string } | null = null;
const listeners = new Set<() => void>();

export function usePosting(): Posting {
  return useSyncExternalStore(subscribe, read, read);
}

export function startPosting(drafts: Draft[]) {
  const busy = posting.kind === 'posting' || posting.kind === 'failed';
  queue = busy ? [...queue, ...drafts] : drafts;
  const total = busy ? posting.total + drafts.length : drafts.length;
  if (posting.kind === 'posting') {
    set({ total });
    return;
  }
  set({ kind: 'posting', current: busy ? posting.current : 1, total, share: 0 });
  void send();
}

export function retryPosting() {
  if (posting.kind !== 'failed') return;
  set({ kind: 'posting' });
  void send();
}

async function send() {
  try {
    while (queue.length > 0) {
      await sendOne(queue[0]);
      queue = queue.slice(1);
      if (queue.length > 0) set({ current: posting.current + 1, share: 0 });
    }
    set({ kind: 'posted' });
  } catch (error) {
    console.warn('A clip did not post', error);
    set({ kind: 'failed' });
  }
}

async function sendOne(draft: Draft) {
  const { video, start, end, cover, city, caption, places, confirmed } = draft;
  // The Post button is off without these. This keeps the rule true if a screen ever changes.
  if (!city || !confirmed) throw new Error('A clip needs a city and the ownership tick');

  if (arrived?.draft !== draft) {
    const upload = await uploadVideo(
      { uri: await playableUri(video), trimStartSeconds: start, trimEndSeconds: end },
      (share) => set({ share }),
    );
    arrived = { draft, uploadId: upload.id };
  }
  await postUpload(arrived.uploadId, {
    caption: caption.trim(),
    cityId: city.id,
    places: places.map(({ place, second }) => ({ placeId: place.id, atSecond: secondInClip(draft, second) })),
    coverSecond: cover === null ? null : secondInClip(draft, cover),
    confirmsOwnership: true,
  });
  arrived = null;
}

function set(changes: Partial<Posting>) {
  posting = { ...posting, ...changes };
  listeners.forEach((listener) => listener());
}

function read() {
  return posting;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
