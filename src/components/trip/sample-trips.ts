// The sample trips themselves, shared by the plan (sample-source.ts) and the chat
// (../chat/sample-chat.ts), so a vote that passes changes the plan. They live in memory and start
// again with the app. Only a development build has them.

import { ana } from '@/lib/sample/people';
import { sampleTrips } from '@/lib/sample/trips';
import type { Stop, Trip } from '@/lib/shapes';

const [lisbonTrip, aloneTrip] = sampleTrips;

/** Where the pin of an 18+ stop goes. A real trip never sends this: PRD open question 17. */
export const HIDDEN_PIN: [number, number] = [-9.1262, 38.7118];

/** The last stop of the first evening, as someone under 18 receives it. */
export const hiddenStop: Stop = {
  id: 'sample-stop-18-plus',
  place: null,
  startsAt: '21:30',
  endsAt: '23:00',
  travel: null,
  cost: null,
  hoursNotConfirmed: false,
  why: { text: '', clip: null, likedBy: [], vote: null },
};

function withHiddenStop(trip: Trip): Trip {
  if (!trip.plan) return trip;
  const days = trip.plan.days.map((day, index) => (index === 0 ? { ...day, stops: [...day.stops, hiddenStop] } : day));
  return { ...trip, plan: { ...trip.plan, days } };
}

const makeTrips = (): Record<string, Trip> => ({
  /** You own it, with three others on it. */
  sample: lisbonTrip,
  /** Ana owns it, you are under 18, and one stop is 18+. */
  'sample-member': { ...withHiddenStop(lisbonTrip), ownerId: ana.id, contributorIds: [] },
  /** Only you, and nothing set. */
  'sample-alone': aloneTrip,
  /** Has dates, and nobody has built the plan. */
  'sample-no-plan': { ...lisbonTrip, phase: 'forming', plan: null },
  /** Never loads. A copy is on the phone. */
  'sample-offline': lisbonTrip,
  /** Loads, but the first try at sending anything in its chat fails (9.10). */
  'sample-no-signal': lisbonTrip,
});

let trips = makeTrips();

export const isSample = (tripId: string) => __DEV__ && Object.hasOwn(trips, tripId);

export const readSample = (tripId: string): Trip => trips[tripId];

export function changeSample(tripId: string, edit: (trip: Trip) => Trip): Trip {
  trips = { ...trips, [tripId]: edit(trips[tripId]) };
  return trips[tripId];
}

export function resetSamples() {
  trips = makeTrips();
}
