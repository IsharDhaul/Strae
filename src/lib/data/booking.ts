// Links to a partner's page for a tour or ticket (PRD section 6.10). Sample data until the rest of B14
// makes it real. Ask only once a plan is final, and never pass what comes back to the feed or the
// planner (rule 1). If asking fails, show no button: a plan or a place is whole without one.

import { sampleBookingLinks } from '../sample/booking';
import { respond } from '../sample/tools';
import type { BookingLink, BookingSpot } from '../shapes';

/** By stop ID. A stop with nothing to book isn't in it, and for someone under 18 it is always empty. */
export async function getTripBookingLinks(tripId: string): Promise<Record<string, BookingLink[]>> {
  return respond(
    Object.fromEntries(Object.entries(sampleBookingLinks).map(([placeId, links]) => [`sample-stop-${placeId}`, links])),
  );
}

/** For a place page. Empty when there is nothing to book, and always for someone under 18. */
export async function getPlaceBookingLinks(placeId: string): Promise<BookingLink[]> {
  return respond(sampleBookingLinks[placeId] ?? []);
}

/** Only for counting, never for ranking. Don't wait for it: the partner's page opens either way. */
export async function recordBookingTap(link: BookingLink, from: BookingSpot): Promise<void> {
  return respond(undefined);
}
