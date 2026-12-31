// Where a trip's screens read and change it: our own data functions, or the sample trips.

import { sampleSource } from '@/components/trip/sample-source';
import { isSample } from '@/components/trip/sample-trips';
import {
  createInvite,
  getTrip,
  getTripLikes,
  leaveTrip,
  moveStop,
  removeStop,
  updateMyTripSettings,
  updateTrip,
} from '@/lib/data/trips';
import { myId } from '@/lib/request';

export type TripSource = {
  isSample: boolean;
  getMyId: () => Promise<string>;
  getTrip: typeof getTrip;
  getLikes: typeof getTripLikes;
  /** [longitude, latitude] of 18+ stops, by stop ID. Always empty for a real trip. */
  hiddenPins: (tripId: string) => Record<string, [number, number]>;
  updateTrip: typeof updateTrip;
  updateMySettings: typeof updateMyTripSettings;
  leaveTrip: typeof leaveTrip;
  createInvite: typeof createInvite;
  moveStop: typeof moveStop;
  removeStop: typeof removeStop;
};

const realSource: TripSource = {
  isSample: false,
  getMyId: myId,
  getTrip,
  getLikes: getTripLikes,
  hiddenPins: () => ({}),
  updateTrip,
  updateMySettings: updateMyTripSettings,
  leaveTrip,
  createInvite,
  moveStop,
  removeStop,
};

export const sourceFor = (tripId: string): TripSource => (isSample(tripId) ? sampleSource : realSource);
