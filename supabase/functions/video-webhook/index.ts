// Mux calls this when an uploaded video is ready or has failed. Its login check is off in
// supabase/config.jsonc: Mux has no account with us, and signs its messages with MUX_WEBHOOK_SECRET instead.

import { createClient } from '@supabase/supabase-js';

import { type Clip, type Clips, handleMessage } from '../_shared/video-webhook.ts';

const webhookSecret = need('MUX_WEBHOOK_SECRET');
const secretKeys = JSON.parse(need('SUPABASE_SECRET_KEYS'));
const database = createClient(need('SUPABASE_URL'), secretKeys.default, { auth: { persistSession: false } });

const clips: Clips = {
  async find(uploadId, signal) {
    const { data, error } = await database
      .from('clips')
      .select('id, source, status, video_playback_id, confirmed_ownership_at')
      .eq('video_upload_id', uploadId)
      .abortSignal(signal)
      .maybeSingle<Clip>();
    if (error) throw new Error(`Could not find the clip: ${error.code}`);
    return data;
  },
  async change(clip, change, signal) {
    const same = database
      .from('clips')
      .update(change)
      .eq('id', clip.id)
      .eq('status', clip.status)
      // Every clip that gets here has no playback ID yet, so this is "still as it was read".
      .is('video_playback_id', null);
    const details = clip.confirmed_ownership_at;
    // Without this, details saved since the read would be missed, and the clip would never reach review.
    const { data, error } = await (details ? same.eq('confirmed_ownership_at', details) : same.is('confirmed_ownership_at', null))
      .select('id')
      .abortSignal(signal);
    if (error) throw new Error(`Could not change the clip: ${error.code}`);
    return data.length > 0;
  },
};

Deno.serve(async (request) => {
  if (request.method !== 'POST') return new Response(null, { status: 405 });
  const message = { text: await request.text(), signature: request.headers.get('mux-signature') };
  return new Response(null, { status: await handleMessage(message, webhookSecret, clips) });
});

function need(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Set ${name}`);
  return value;
}
