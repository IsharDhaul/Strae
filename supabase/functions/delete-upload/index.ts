// The app calls this to delete one of the person's own clips. Never run or deploy it with
// --no-verify-jwt. As in create-upload, that check also lets in the app's public key with nobody signed
// in, so this asks who the person is as well.

import { createClient } from '@supabase/supabase-js';

import type { ListedFile } from '../_shared/delete-file.ts';
import { deleteUpload } from '../_shared/delete-upload.ts';
import type { MuxToken } from '../_shared/mux.ts';

const secretKeys = JSON.parse(need('SUPABASE_SECRET_KEYS'));
const database = createClient(need('SUPABASE_URL'), secretKeys.default, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const token: MuxToken = { id: need('MUX_TOKEN_ID'), secret: need('MUX_TOKEN_SECRET') };

Deno.serve(async (request) => {
  if (request.method !== 'POST') return new Response(null, { status: 405 });
  const { status, body } = await deleteUpload(
    await request.text(),
    {
      async whoIsAsking() {
        const login = (request.headers.get('authorization') ?? '').replace(/^Bearer /i, '');
        if (!login) return null;
        const { data, error } = await database.auth.getClaims(login);
        return !error && data?.claims.role === 'authenticated' ? data.claims.sub : null;
      },
      async remove(person, clipId) {
        const { data, error } = await database.rpc('delete_upload', { person, clip_id: clipId });
        if (error?.code === 'P0002') return null;
        if (error) throw new Error(`Could not delete the clip: ${error.code}`);
        return data as ListedFile[];
      },
      async finish(fileId) {
        const { error } = await database.from('files_to_delete').delete().eq('id', fileId);
        if (error) throw new Error(`Could not take a file off the list: ${error.code}`);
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
