// The app calls this for the booking links of a finished plan or of a place, and when someone opens one.
// Never run or deploy it with --no-verify-jwt. As in create-upload, that check also lets in the app's
// public key with nobody signed in, so this asks who the person is as well.

import { createClient } from '@supabase/supabase-js';

import { bookingLinks, type LinkRow } from '../_shared/booking-links.ts';

const secretKeys = JSON.parse(need('SUPABASE_SECRET_KEYS'));
const server = createClient(need('SUPABASE_URL'), secretKeys.default, {
  auth: { persistSession: false, autoRefreshToken: false },
});

Deno.serve(async (request) => {
  if (request.method !== 'POST') return new Response(null, { status: 405 });
  const { status, body } = await bookingLinks(await request.text(), {
    async whoIsAsking() {
      const login = (request.headers.get('authorization') ?? '').replace(/^Bearer /i, '');
      if (!login) return null;
      const { data, error } = await server.auth.getClaims(login);
      return !error && data?.claims.role === 'authenticated' ? data.claims.sub : null;
    },
    async find(person, spot) {
      const asked = 'tripId' in spot ? { trip_id: spot.tripId } : { place_id: spot.placeId };
      const { data, error } = await server.rpc('get_booking_links', { person, ...asked });
      if (error) throw new Error(`Could not read the links: ${error.code}`);
      return data as LinkRow[];
    },
    async saveTap(person, linkId, stopId) {
      const { error } = await server.rpc('save_booking_tap', { person, link_id: linkId, trip_item_id: stopId });
      if (error && error.code !== 'P0002') throw new Error(`Could not save a tap: ${error.code}`);
      return !error;
    },
  });
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
});

function need(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Set ${name}`);
  return value;
}
