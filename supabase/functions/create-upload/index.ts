// The app calls this just before it sends a clip's video, and gets a one-time link to send it to.
// Never run or deploy it with --no-verify-jwt. That check alone is not enough either: it also lets in
// the app's public key with nobody signed in, so this asks who the person is as well.

import { createClient } from '@supabase/supabase-js';

import { createUpload, type Refusal } from '../_shared/create-upload.ts';
import type { MuxToken } from '../_shared/mux.ts';

const secretKeys = JSON.parse(need('SUPABASE_SECRET_KEYS'));
const database = createClient(need('SUPABASE_URL'), secretKeys.default, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const token: MuxToken = { id: need('MUX_TOKEN_ID'), secret: need('MUX_TOKEN_SECRET') };

Deno.serve(async (request) => {
  if (request.method !== 'POST') return new Response(null, { status: 405 });
  const { status, body } = await createUpload(
    await request.text(),
    {
      async whoIsAsking() {
        const login = (request.headers.get('authorization') ?? '').replace(/^Bearer /i, '');
        if (!login) return null;
        const { data, error } = await database.auth.getClaims(login);
        return !error && data?.claims.role === 'authenticated' ? data.claims.sub : null;
      },
      async check(person) {
        const { data, error } = await database.rpc('check_uploader', { person });
        if (error) throw new Error(`Could not check the person: ${error.code}`);
        return data as Refusal | null;
      },
      async start(person, uploadId, seconds) {
        const { data, error } = await database.rpc('start_upload', { person, upload_id: uploadId, seconds });
        if (error?.code === '42501') return { refusal: error.message as Refusal };
        if (error) throw new Error(`Could not save the clip: ${error.code}`);
        return { clipId: data as string };
      },
    },
    token,
  );
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
});

function need(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Set ${name}`);
  return value;
}
