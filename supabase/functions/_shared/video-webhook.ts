// What a message from Mux does to a clip. Mux can send a message twice, or two in the wrong order, so
// a message only ever fills in a clip that has no video yet, and only moves it forwards.

import { checkSignature } from './mux.ts';

/** Mux gives up after five seconds and sends the message again, so we stop a little before that. */
export const maxWaitMs = 4000;
const maxTries = 3;

export const unreadable = "We couldn't read this video. Try saving it again and posting the new copy.";

export type ClipStatus = 'uploading' | 'processing' | 'in-review' | 'team-only' | 'live' | 'rejected' | 'removed';
export type Clip = { id: string; status: ClipStatus; video_playback_id: string | null };
export type ClipChange = {
  status?: ClipStatus;
  status_reason?: string;
  video_asset_id?: string;
  video_playback_id?: string;
  duration_seconds?: number;
};

export type Clips = {
  find(uploadId: string, signal: AbortSignal): Promise<Clip | null>;
  /** Saves the change only if the clip's status and playback ID are still as given. False if not. */
  change(clip: Clip, change: ClipChange, signal: AbortSignal): Promise<boolean>;
};

type News =
  | { kind: 'ready'; uploadId: string; assetId: string; playbackId: string; seconds: number }
  | { kind: 'failed'; uploadId: string };

/** Returns the HTTP status to answer with. Mux sends the message again after anything but a 2xx. */
export async function handleMessage(
  message: { text: string; signature: string | null },
  secret: string,
  clips: Clips,
  { now = new Date(), waitMs = maxWaitMs } = {},
): Promise<number> {
  if (!checkSignature(message.text, message.signature, secret, now)) return 401;

  let news: News | null;
  try {
    news = readNews(JSON.parse(message.text));
  } catch {
    return 400;
  }
  if (!news) return 200;

  const signal = AbortSignal.timeout(waitMs);
  const tooLate = new Promise<never>((_, reject) => {
    signal.addEventListener('abort', () => reject(new Error('The database took too long')));
  });
  try {
    return await Promise.race([save(news, clips, signal), tooLate]);
  } catch (error) {
    console.error('Could not save a message from Mux', error instanceof Error ? error.message : 'unknown');
    return 500;
  }
}

async function save(news: News, clips: Clips, signal: AbortSignal): Promise<number> {
  for (let tries = 0; tries < maxTries; tries++) {
    const clip = await clips.find(news.uploadId, signal);
    const change = clip && changeFor(clip, news);
    if (!change || (await clips.change(clip, change, signal))) return 200;
  }
  throw new Error('The clip kept changing');
}

function changeFor(clip: Clip, news: News): ClipChange | null {
  if (clip.video_playback_id) return null;
  if (news.kind === 'failed') {
    const isWaiting = ['uploading', 'processing', 'in-review'].includes(clip.status);
    return isWaiting ? { status: 'rejected', status_reason: unreadable } : null;
  }
  return {
    // A removed or rejected clip gets these too, so its file can still be found and deleted.
    video_asset_id: news.assetId,
    video_playback_id: news.playbackId,
    duration_seconds: news.seconds,
    ...(clip.status === 'uploading' && { status: 'processing' }),
  };
}

type Message = {
  type?: string;
  data?: {
    id?: string;
    upload_id?: string;
    duration?: number;
    playback_ids?: { id: string; policy: string }[];
  };
};

/** Null for a message that is not about one of our uploads being ready or failing. */
function readNews({ type, data }: Message): News | null {
  if (type === 'video.upload.errored' && data?.id) return { kind: 'failed', uploadId: data.id };
  if (!data?.id || !data.upload_id) return null;
  if (type === 'video.asset.errored') return { kind: 'failed', uploadId: data.upload_id };
  if (type !== 'video.asset.ready') return null;

  const playbackId = data.playback_ids?.find((playback) => playback.policy === 'signed')?.id;
  if (!playbackId || !data.duration) {
    console.error('A ready video has no private playback ID or no length');
    return null;
  }
  return { kind: 'ready', uploadId: data.upload_id, assetId: data.id, playbackId, seconds: data.duration };
}
