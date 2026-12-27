// Which journeys the globe draws as flights. Only for the drawing: what counts as a flight on the
// Flights board is still open (PRD open question 9), and the server counts those itself.

import { milesBetween } from './cities';
import type { TransportMode } from './shapes';

/** When nobody said how they traveled, this far in a straight line is taken as a flight. */
export const FLIGHT_MILES = 300;

type Place = { latitude: number; longitude: number };

/** `mode` is how they traveled, or null when nobody said. */
export function isFlight(from: Place, to: Place, mode: TransportMode | null): boolean {
  return mode === null ? milesBetween(from, to) >= FLIGHT_MILES : mode === 'plane';
}
