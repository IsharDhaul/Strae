// The review page calls this to list, approve, reject and take down clips. Never run or deploy it with
// --no-verify-jwt. As in create-upload, that check also lets in the app's public key with nobody signed
// in, so this asks who the person is as well.

import { createClient } from '@supabase/supabase-js';

import type { MuxSigningKey } from '../_shared/mux.ts';
import { reviewClip } from '../_shared/review-clip.ts';

const secretKeys = JSON.parse(need('SUPABASE_SECRET_KEYS'));
const database = createClient(need('SUPABASE_URL'), secretKeys.default, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const key: MuxSigningKey = { id: need('MUX_SIGNING_KEY'), privateKey: need('MUX_PRIVATE_KEY') };

Deno.serve(async (request) => {
  const { status, body } = await reviewClip(
    // Not a 405, so a stranger gets the same answer to this too.
    request.method === 'POST' ? await request.text() : '',
    {
      async whoIsAsking() {
        const login = (request.headers.get('authorization') ?? '').replace(/^Bearer /i, '');
        if (!login) return null;
        const { data, error } = await database.auth.getClaims(login);
        return !error && data?.claims.role === 'authenticated' ? data.claims.sub : null;
      },
      async call(name, values) {
        const { data, error } = await database.rpc(name, values);
        return { data, error };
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
