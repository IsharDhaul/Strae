// The app calls this to delete the account of the person asking, and nobody else's. Never run or deploy
// it with --no-verify-jwt. As in create-upload, that check also lets in the app's public key with nobody
// signed in, so this asks who the person is as well.
// Deleting the sign-in deletes their rows, and the database lists their clips' files for the clean-up.

import { createClient } from '@supabase/supabase-js';

const secretKeys = JSON.parse(need('SUPABASE_SECRET_KEYS'));
const server = createClient(need('SUPABASE_URL'), secretKeys.default, {
  auth: { persistSession: false, autoRefreshToken: false },
});

Deno.serve(async (request) => {
  if (request.method !== 'POST') return new Response(null, { status: 405 });
  try {
    const person = await whoIsAsking(request);
    if (!person) return answer(401, { error: 'signed out' });
    // First, because nothing would lead back to the photo once the account is gone.
    await deletePhotos(person);
    const { error } = await server.auth.admin.deleteUser(person);
    // Already gone, when a phone that lost its connection asks again.
    if (error && error.status !== 404) throw new Error(`Could not delete the sign-in: ${error.code}`);
    return answer(200, { deleted: true });
  } catch (error) {
    console.error('Could not delete an account', error instanceof Error ? error.message : 'unknown');
    return answer(500, { error: 'failed' });
  }
});

async function whoIsAsking(request: Request): Promise<string | null> {
  const login = (request.headers.get('authorization') ?? '').replace(/^Bearer /i, '');
  if (!login) return null;
  const { data, error } = await server.auth.getClaims(login);
  return !error && data?.claims.role === 'authenticated' ? data.claims.sub : null;
}

async function deletePhotos(person: string): Promise<void> {
  const photos = server.storage.from('profile-photos');
  const { data, error } = await photos.list(person);
  if (error) throw new Error(`Could not list the photos: ${error.name}`);
  if (data.length === 0) return;
  const removed = await photos.remove(data.map((photo) => `${person}/${photo.name}`));
  if (removed.error) throw new Error(`Could not delete the photos: ${removed.error.name}`);
}

const answer = (status: number, body: object) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

function need(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Set ${name}`);
  return value;
}
