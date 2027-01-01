// The sample trips themselves, shared by the plan (sample-source.ts) and the chat
// (../chat/sample-chat.ts), so a vote that passes changes the plan. They live in memory and start
// again with the app. Only a development build has them.

import { ana, ben } from '@/lib/sample/people';
import { belemTower, nameOnly, sampleCasino, sampleRooftop, sampleWineBar, senhoraDoMonte } from '@/lib/sample/places';
import { hoursFromNow, sampleLine } from '@/lib/sample/tools';
import { sampleTrips } from '@/lib/sample/trips';
import type { Place, PlaceOr18Plus, Stop, Trip } from '@/lib/shapes';

const [lisbonTrip, aloneTrip] = sampleTrips;

/** Who you are on a sample trip with nightlife in it. */
type Reader = 'adult' | 'under-18' | 'all-under-18';
const readers: Record<string, Reader> = {
  'sample-nightlife': 'adult',
  'sample-member': 'under-18',
  'sample-all-under-18': 'all-under-18',
};
/** Undefined on a trip with no nightlife. */
export const readerOf = (tripId: string): Reader | undefined => readers[tripId];

/** Stands in for the database (B13): what that person gets of a bar, a club or a casino. */
export function seenBy(reader: Reader, place: Place): PlaceOr18Plus {
  if (reader === 'adult') return place;
  return reader === 'under-18' && place.minimumAge !== undefined ? nameOnly(place) : null;
}

type Way = { from: Place; minutes: number; distanceMeters: number };

function nightStop(reader: Reader, full: Place, startsAt: string, endsAt: string, way: Way | null): Stop {
  const place = seenBy(reader, full);
  const line = way && sampleLine([[way.from.latitude, way.from.longitude], [full.latitude, full.longitude]]);
  return {
    id: `sample-stop-${full.id}`,
    place,
    startsAt,
    endsAt,
    travel: place && way && { mode: 'walk', minutes: way.minutes, distanceMeters: way.distanceMeters, routeLine: line },
    cost: null,
    hoursNotConfirmed: place !== null && !place.isNameOnly,
    why: {
      text: reader === 'adult' ? 'Sample: the group voted for it' : '',
      clip: null,
      likedBy: place ? [ana, ben] : [],
      vote: place && { yes: 3, no: 0, closedAt: hoursFromNow(-60) },
    },
  };
}

/** An 18+ bar and a casino on the first evening, and a 21+ bar on the second. */
function withNightlife(trip: Trip, reader: Reader): Trip {
  if (!trip.plan) return trip;
  const evenings = [
    [
      nightStop(reader, sampleWineBar, '20:15', '21:15', { from: senhoraDoMonte, minutes: 10, distanceMeters: 740 }),
      nightStop(reader, sampleCasino, '23:15', '00:30', null),
    ],
    [nightStop(reader, sampleRooftop, '21:00', '22:30', { from: belemTower, minutes: 18, distanceMeters: 1300 })],
  ];
  const days = trip.plan.days.map((day, index) => ({ ...day, stops: [...day.stops, ...(evenings[index] ?? [])] }));
  return { ...trip, openVotes: 3, plan: { ...trip.plan, days } };
}

const makeTrips = (): Record<string, Trip> => ({
  /** You own it, with three others on it. */
  sample: lisbonTrip,
  /** Ana owns it and you are under 18. It has bars and a casino. */
  'sample-member': { ...withNightlife(lisbonTrip, 'under-18'), ownerId: ana.id, contributorIds: [] },
  /** The same bars and casino when you are 18 or over. */
  'sample-nightlife': withNightlife(lisbonTrip, 'adult'),
  /** And when nobody on the trip is 18 or over. */
  'sample-all-under-18': withNightlife(lisbonTrip, 'all-under-18'),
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
