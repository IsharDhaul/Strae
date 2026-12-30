// The app calls this just before it plays a clip or shows a list of them, and gets links that run out.
// Never run or deploy it with --no-verify-jwt. That check alone is not enough either: it also lets in
// the app's public key with nobody signed in, so this asks who the person is as well.

import { createClient } from '@supabase/supabase-js';

import type { MuxSigningKey } from '../_shared/mux.ts';
import { type PlayableClip, playClip } from '../_shared/play-clip.ts';

const url = need('SUPABASE_URL');
const publishableKeys = JSON.parse(need('SUPABASE_PUBLISHABLE_KEYS'));
const key: MuxSigningKey = { id: need('MUX_SIGNING_KEY'), privateKey: need('MUX_PRIVATE_KEY') };

Deno.serve(async (request) => {
  if (request.method !== 'POST') return new Response(null, { status: 405 });
  const authorization = request.headers.get('authorization') ?? '';
  // Reads as the person asking, never with the secret key, so the access rules on clips decide.
  const database = createClient(url, publishableKeys.default, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: authorization } },
  });

  const { status, body } = await playClip(
    await request.text(),
    {
      async isSignedIn() {
        const token = authorization.replace(/^Bearer /i, '');
        if (!token) return false;
        const { data, error } = await database.auth.getClaims(token);
        return !error && data?.claims.role === 'authenticated';
      },
      async findClips(clipIds) {
        const { data, error } = await database
          .from('clips')
          .select('id, status, video_playback_id, cover_second')
          .in('id', clipIds)
          .returns<PlayableClip[]>();
        if (error) throw new Error(`Could not read the clips: ${error.code}`);
        return data;
      },
    },
    key,
  );
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
});

function need(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Set ${name}`);
  return value;
}
