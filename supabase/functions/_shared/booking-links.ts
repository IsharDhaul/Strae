// Gives an adult the checked booking links of a trip or a place, and saves which one they opened
// (PRD section 6.10). The database decides who gets what. Ranking and the planner must never use this.

import type { Answer } from './play-clip.ts';

/** A row of `get_booking_links`. */
export type LinkRow = {
  /** The stop or the place. */
  spot_id: string;
  link_id: string;
  partner: string;
  url: string;
  price_amount: number | null;
  price_currency: string | null;
  price_checked_on: string | null;
  is_tracked: boolean;
};

export type Bookings = {
  /** Null when nobody is signed in. */
  whoIsAsking(): Promise<string | null>;
  find(personId: string, spot: { tripId: string } | { placeId: string }): Promise<LinkRow[]>;
  /** False when this person may not open that link there. */
  saveTap(personId: string, linkId: string, stopId: string | null): Promise<boolean>;
};

/** `text` is the request's body: `{ tripId }`, `{ placeId }` or `{ tapped: { linkId, stopId } }`. */
export async function bookingLinks(text: string, bookings: Bookings): Promise<Answer> {
  try {
    const personId = await bookings.whoIsAsking();
    if (!personId) return { status: 401, body: { error: 'signed out' } };
    const asked = read(text);
    if (!asked) return { status: 400, body: { error: 'bad request' } };
    if ('linkId' in asked) {
      const isSaved = await bookings.saveTap(personId, asked.linkId, asked.stopId);
      return isSaved ? { status: 200, body: { saved: true } } : { status: 404, body: { error: 'not found' } };
    }
    // Under 18 the list is empty, the same as when there is nothing to book, so nothing hints at a link.
    return { status: 200, body: { links: await bookings.find(personId, asked) } };
  } catch (error) {
    console.error('Could not answer about booking links', error instanceof Error ? error.message : 'unknown');
    return { status: 500, body: { error: 'failed' } };
  }
}

function read(text: string): { tripId: string } | { placeId: string } | { linkId: string; stopId: string | null } | null {
  try {
    const { tripId, placeId, tapped } = JSON.parse(text) ?? {};
    if (isId(tripId)) return { tripId };
    if (isId(placeId)) return { placeId };
    if (!isId(tapped?.linkId)) return null;
    const stopId = tapped.stopId ?? null;
    return stopId === null || isId(stopId) ? { linkId: tapped.linkId, stopId } : null;
  } catch {
    return null;
  }
}

function isId(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
}
