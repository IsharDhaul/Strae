// Keeps the links to clips while they work, in memory only. No React and no Supabase in here, so the
// tests in pipeline/video/ can run it.

export type VideoAnswer = { video: string; picture: string; secondsLeft: number };
export type PicturesAnswer = { pictures: Record<string, string>; secondsLeft: number };

export type LinkServer = {
  video(clipId: string): Promise<VideoAnswer>;
  /** Up to 100. Leaves out any that can't be shown. */
  pictures(clipIds: string[]): Promise<PicturesAnswer>;
};

/** Links are dropped this long before they end. More than the longest clip, so one handed out always lasts. */
export const spareSeconds = 5 * 60;

type Kept<T> = { value: T; until: number };

export function keepLinks(server: LinkServer, now: () => number = Date.now) {
  const videos = new Map<string, Kept<VideoAnswer>>();
  const pictures = new Map<string, Kept<string>>();
  const onTheirWay = new Map<string, Promise<VideoAnswer>>();
  /** Goes up at sign-out, so an answer to the last person's question is never kept or handed out. */
  let turn = 0;

  /** The time runs from when we asked, so a slow answer never makes a link look newer than it is. */
  async function ask<T extends { secondsLeft: number }>(question: () => Promise<T>) {
    const asked = { at: now(), turn };
    const answer = await question();
    if (asked.turn !== turn) throw new Error('Signed out before the links came');
    return { answer, until: asked.at + (answer.secondsLeft - spareSeconds) * 1000 };
  }

  function find<T>(kept: Map<string, Kept<T>>, clipId: string): T | null {
    const found = kept.get(clipId);
    if (found && now() < found.until) return found.value;
    kept.delete(clipId);
    return null;
  }

  async function askVideo(clipId: string): Promise<VideoAnswer> {
    const { answer, until } = await ask(() => server.video(clipId));
    videos.set(clipId, { value: answer, until });
    return answer;
  }

  return {
    /** `isFresh` is for "Try again": it never gives back a link that has just failed. */
    async video(clipId: string, { isFresh = false } = {}): Promise<VideoAnswer> {
      const waiting = onTheirWay.get(clipId);
      if (waiting) return waiting;
      if (isFresh) videos.delete(clipId);
      const kept = find(videos, clipId);
      if (kept) return kept;

      const asking = askVideo(clipId).finally(() => {
        if (onTheirWay.get(clipId) === asking) onTheirWay.delete(clipId);
      });
      onTheirWay.set(clipId, asking);
      return asking;
    },

    /** The links to the clips' pictures by clip ID, asked for in one request. */
    async pictures(clipIds: string[]): Promise<Record<string, string>> {
      const found: Record<string, string> = {};
      const missing: string[] = [];
      for (const clipId of new Set(clipIds)) {
        const kept = find(pictures, clipId);
        if (kept) found[clipId] = kept;
        else missing.push(clipId);
      }
      if (missing.length === 0) return found;

      const { answer, until } = await ask(() => server.pictures(missing));
      for (const [clipId, value] of Object.entries(answer.pictures)) pictures.set(clipId, { value, until });
      return { ...found, ...answer.pictures };
    },

    forget() {
      turn += 1;
      videos.clear();
      pictures.clear();
      onTheirWay.clear();
    },
  };
}
