// Made-up story cards, for looking at every card and state on a phone without changing anything
// real. Only a development build has it: open strae://cards?sample=full, or `empty`, `under-18`,
// `loading` or `failed` in place of `full`. The first trip, Tokyo to Osaka, has everything a card
// can print. The others have only what a trip found in photos has, so the cards that need more say so.

import { globeDataOf } from '@/components/home/data';
import { loadSampleHome } from '@/components/home/sample';
import { belemTower, fushimiInari, hanoi, marrakech, monteAlban } from '@/lib/sample/places';
import { dayFromNow, respond } from '@/lib/sample/tools';
import { DataError, type City, type PastTrip } from '@/lib/shapes';

import type { CardsData, CardsSource, InviteFacts, Picture, TripFacts } from './data';

export const sampleNames = ['full', 'empty', 'under-18', 'loading', 'failed'] as const;
export type SampleName = (typeof sampleNames)[number];

export const asSampleName = (value: string | undefined): SampleName | null =>
  (__DEV__ && sampleNames.find((name) => name === value)) || null;

// Our own drawings, each with "Sample" written on it, standing in for the person's photos.
const pictures: Picture[] = [
  require('@/assets/sample-clips/gates.jpg'),
  require('@/assets/sample-clips/sunrise.jpg'),
  require('@/assets/sample-clips/bridge.jpg'),
  require('@/assets/sample-clips/castle.jpg'),
  require('@/assets/sample-clips/ruins.jpg'),
  require('@/assets/sample-clips/belem.jpg'),
];

const JAPAN = 'sample-past-japan';

async function load(name: SampleName): Promise<CardsData> {
  // Long enough to see the loading shapes, which only show after 300 ms.
  if (name === 'loading') await new Promise((resolve) => setTimeout(resolve, 6000));
  await respond(undefined);
  if (name === 'failed') throw new DataError('offline');
  const isEmpty = name === 'empty';
  const home = await loadSampleHome(isEmpty ? 'empty' : 'trips');
  const globe = globeDataOf(home);
  return {
    account: { id: 'sample-you', name: 'Sam Ortiz', isUnder18: name === 'under-18' },
    trips: home.trips,
    ahead: home.next?.endsOn ? [{ tripId: home.next.id, name: 'Sample: Venice', availableOn: home.next.endsOn }] : [],
    globe: { ...globe, rings: isEmpty ? [] : [marrakech, hanoi] },
    wanted: isEmpty
      ? []
      : [
          { kind: 'place', place: fushimiInari },
          { kind: 'place', place: belemTower },
          { kind: 'place', place: monteAlban },
          { kind: 'city', city: marrakech },
        ],
  };
}

async function tripFacts(trip: PastTrip): Promise<TripFacts> {
  await respond(undefined);
  const home = await loadSampleHome('trips');
  const start = home.starts?.mainCity ?? null;
  const ranked = trip.stops
    .flatMap(({ city, score }) => (score === null ? [] : [{ name: city.name, city: city.country, score, picture: null }]))
    .sort((a, b) => b.score - a.score);
  if (trip.id !== JAPAN) {
    // As a trip found in photos is with photo access off: no photos, no group, and only cities scored.
    return {
      trip,
      start,
      dates: null,
      friends: null,
      decidedBy: 'you',
      photoCount: null,
      photos: [],
      favourite: null,
      cover: null,
      bestDay: null,
      plan: null,
      places: ranked,
    };
  }
  const month = trip.month ?? dayFromNow(-600).slice(0, 7);
  return {
    trip: { ...trip, score: 8.9 },
    start,
    dates: { from: `${month}-03`, to: `${month}-11` },
    friends: 3,
    decidedBy: 'group-vote',
    photoCount: 733,
    photos: pictures,
    favourite: 3,
    cover: pictures[0],
    bestDay: `${month}-08`,
    plan: { clipsLiked: 41, madeThePlan: 18, went: 15, votes: 12, passed: 9 },
    // Made-up scores for real sights, because only cities can be ranked so far.
    places: [
      { name: 'Fushimi Inari Taisha', city: 'Kyoto', score: 9.8, picture: pictures[0] },
      { name: 'Shibuya Crossing', city: 'Tokyo', score: 9.4, picture: pictures[2] },
      { name: 'Dotonbori', city: 'Osaka', score: 9.1, picture: pictures[3] },
      { name: 'Gion at dusk', city: 'Kyoto', score: 8.7, picture: pictures[1] },
      { name: 'Senso-ji', city: 'Tokyo', score: 8.2, picture: pictures[4] },
    ],
  };
}

async function inviteFacts(tripId: string): Promise<InviteFacts> {
  await respond(undefined);
  const { next } = await loadSampleHome('trips');
  if (!next) throw new DataError('not-found');
  const destination: City = next.destination;
  return {
    tripId,
    destination,
    month: next.startsOn?.slice(0, 7) ?? null,
    going: next.members.length,
    joinCode: 'VEN-4K7Q',
    cover: pictures[5],
  };
}

export function sampleCards(name: SampleName): CardsSource {
  return {
    isSample: true,
    load: () => load(name),
    tripFacts,
    inviteFacts,
    // A sample never writes to the database.
    save: () => respond(undefined),
  };
}
