// Receives the two removal forms on Strae's website and saves each request in removal_requests.
// Anyone can call it, because the forms must work without an account: deploy it with
// --no-verify-jwt.

import { createClient } from '@supabase/supabase-js';

import { checkRequest } from './request.ts';

const siteOrigin = Deno.env.get('SITE_ORIGIN');
if (!siteOrigin) throw new Error('Set SITE_ORIGIN to the website address, such as https://example.com');

const secretKeys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')!);
const database = createClient(Deno.env.get('SUPABASE_URL')!, secretKeys.default, {
  auth: { persistSession: false },
});

const headers = {
  'Access-Control-Allow-Origin': siteOrigin,
  'Access-Control-Allow-Headers': 'content-type',
  'Access-Control-Allow-Methods': 'POST',
};

const maxCharacters = 20_000;
// No 0, O, 1, I or L, so a reference can be read out loud.
const referenceLetters = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

function newReference(): string {
  const letters = Array.from(
    crypto.getRandomValues(new Uint32Array(8)),
    (value) => referenceLetters[value % referenceLetters.length],
  ).join('');
  return `${letters.slice(0, 4)}-${letters.slice(4)}`;
}

function reply(status: number, body: object): Response {
  return Response.json(body, { status, headers });
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return reply(405, { problems: ['Only POST works here.'] });

  const text = await request.text();
  if (text.length > maxCharacters) return reply(413, { problems: ['The request is too long.'] });

  let form: unknown;
  try {
    form = JSON.parse(text);
  } catch {
    return reply(400, { problems: ['The request could not be read.'] });
  }

  const checked = checkRequest(form);
  if (!checked.ok) return reply(400, { problems: checked.problems });

  const reference = newReference();
  const { error } = await database
    .from('removal_requests')
    .insert({ reference, ...checked.request });
  if (error) {
    // The code only: the full error can repeat what the person wrote, and logs are not the place.
    console.error('Could not save a removal request', error.code);
    return reply(500, { problems: ['The request was not saved.'] });
  }
  return reply(201, { reference });
});
