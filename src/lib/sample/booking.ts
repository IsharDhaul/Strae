import type { BookingLink } from '../shapes';
import { castle, jeronimos, tileMuseum } from './places';
import { dayFromNow } from './tools';

/** By place ID: with a price and a commission, without either, and from both partners. */
export const sampleBookingLinks: Record<string, BookingLink[]> = {
  [jeronimos.id]: [link('1', 'viator', 19, true)],
  [castle.id]: [link('2', 'viator', null, false)],
  [tileMuseum.id]: [link('3', 'viator', 24, true), link('4', 'getyourguide', null, true)],
};

function link(id: string, partner: BookingLink['partner'], from: number | null, isTracked: boolean): BookingLink {
  return {
    id: `sample-booking-${id}`,
    partner,
    url: `https://example.com/sample-booking/${id}`,
    fromPrice: from === null ? null : { amount: from, currency: 'EUR', checkedOn: dayFromNow(0) },
    isTracked,
  };
}
