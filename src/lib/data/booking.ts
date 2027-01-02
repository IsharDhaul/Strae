// Links to a partner's page for a tour or ticket (PRD section 6.10). Ask only once a plan is final, and
// never pass what comes back to the feed or the planner (rule 1). If asking fails, show no button: a
// plan or a place is whole without one.

import type { BookingLink, BookingSpot } from '../shapes';
import { toPrice } from '../rows';
import { askFunction } from '../video/ask';

/** What the `booking-links` function sends, for a stop or a place. */
type LinkRow = {
  spot_id: string;
  link_id: string;
  partner: BookingLink['partner'];
  url: string;
  price_amount: number | null;
  price_currency: string | null;
  price_checked_on: string | null;
  is_tracked: boolean;
};

const maxWaitMs = 10_000;

/** By stop ID. A stop with nothing to book isn't in it, and for someone under 18 it is always empty. */
export async function getTripBookingLinks(tripId: string): Promise<Record<string, BookingLink[]>> {
  const byStop: Record<string, BookingLink[]> = {};
  for (const row of await readLinks({ tripId })) (byStop[row.spot_id] ??= []).push(toLink(row));
  return byStop;
}

/** For a place page. Empty when there is nothing to book, and always for someone under 18. */
export async function getPlaceBookingLinks(placeId: string): Promise<BookingLink[]> {
  return (await readLinks({ placeId })).map(toLink);
}

/** Only for counting, never for ranking. Don't wait for it: the partner's page opens either way. */
export async function recordBookingTap(link: BookingLink, from: BookingSpot): Promise<void> {
  const stopId = from.kind === 'stop' ? from.stopId : null;
  await askFunction('booking-links', { tapped: { linkId: link.id, stopId } }, maxWaitMs);
}

async function readLinks(spot: { tripId: string } | { placeId: string }): Promise<LinkRow[]> {
  return (await askFunction<{ links: LinkRow[] }>('booking-links', spot, maxWaitMs)).links;
}

function toLink(row: LinkRow): BookingLink {
  return {
    id: row.link_id,
    partner: row.partner,
    url: row.url,
    fromPrice: toPrice(row.price_amount, row.price_currency, row.price_checked_on),
    isTracked: row.is_tracked,
  };
}
