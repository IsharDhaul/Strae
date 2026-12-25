import type { Person, Place, Plan, Stop, Trip, Vote, WantToGo } from '../shapes';
import { ana, ben, cleo, me } from './people';
import { belemTower, castle, jeronimos, kyoto, lisbon, monteAlban, oaxaca, porto, senhoraDoMonte, tileMuseum } from './places';
import { dayFromNow, hoursFromNow } from './tools';

const group = [me, ana, ben, cleo];
const checkedOn = dayFromNow(-2);

function stop(
  place: Place,
  startsAt: string,
  endsAt: string,
  minutesFromLast: number | null,
  euros: number,
  text: string,
  clipId: string | null,
  likedBy: Person[],
): Stop {
  return {
    id: `sample-stop-${place.id}`,
    place,
    startsAt,
    endsAt,
    travel: minutesFromLast === null ? null : { mode: minutesFromLast > 25 ? 'transit' : 'walk', minutes: minutesFromLast },
    cost: { amount: euros, currency: 'EUR', checkedOn },
    why: { text, clipId, likedBy, vote: null },
  };
}

const lisbonPlan: Plan = {
  checkedAt: hoursFromNow(-20),
  journey: [
    {
      id: 'sample-leg-train',
      mode: 'train',
      from: { kind: 'city', city: porto },
      to: lisbon,
      day: dayFromNow(18),
      departsAt: '08:40',
      arrivesAt: '11:50',
    },
  ],
  days: [
    {
      day: dayFromNow(18),
      stops: [
        stop(castle, '14:00', '16:00', null, 15, 'Sample: Ben liked a clip of it', 'sample-clip-castle', [ben]),
        stop(senhoraDoMonte, '18:30', '19:30', 14, 0, 'Sample: from the sunrise clip you both liked', 'sample-clip-sunrise', [me, ana]),
      ],
      cost: { amount: 15, currency: 'EUR', checkedOn },
    },
    {
      day: dayFromNow(19),
      stops: [
        stop(jeronimos, '10:00', '11:30', null, 18, 'Sample: in a clip three of you liked', 'sample-clip-belem', [me, ana, cleo]),
        stop(belemTower, '12:00', '13:00', 15, 15, 'Sample: in the same clip, a short walk away', 'sample-clip-belem', [me, ana, cleo]),
      ],
      cost: { amount: 33, currency: 'EUR', checkedOn },
    },
    { day: dayFromNow(20), stops: [], cost: null },
  ],
};

/** Handed out by `buildPlan` for any trip, whatever its destination. */
export const samplePlan = lisbonPlan;

export const sampleTrips: Trip[] = [
  {
    id: 'sample-trip-lisbon',
    name: 'Sample trip to Lisbon',
    destination: lisbon,
    startsOn: dayFromNow(18),
    endsOn: dayFromNow(20),
    phase: 'planned',
    members: group,
    openVotes: 1,
    ideaCount: 0,
    ownerId: me.id,
    startsFrom: { kind: 'city', city: porto },
    straeMaySuggest: true,
    mySettings: { voteNotifications: true, keepOffline: true },
    plan: lisbonPlan,
    ideas: [],
  },
  {
    id: 'sample-trip-oaxaca',
    name: 'Sample trip to Oaxaca',
    destination: oaxaca,
    startsOn: null,
    endsOn: null,
    phase: 'forming',
    members: [me],
    openVotes: 0,
    ideaCount: 1,
    ownerId: me.id,
    startsFrom: { kind: 'home' },
    straeMaySuggest: true,
    mySettings: { voteNotifications: true, keepOffline: true },
    plan: null,
    ideas: [{ id: 'sample-idea-monte-alban', place: monteAlban, clipId: 'sample-clip-ruins', addedBy: me }],
  },
];

/** One yes short of passing: the user's own yes is the third of four. */
export const sampleVote: Vote = {
  id: 'sample-vote-tiles',
  tripId: 'sample-trip-lisbon',
  change: { kind: 'add' },
  place: tileMuseum,
  clipId: null,
  proposedBy: ana,
  ballots: [
    { person: me, answer: null },
    { person: ana, answer: 'yes' },
    { person: ben, answer: 'yes' },
    { person: cleo, answer: null },
  ],
  closesAt: hoursFromNow(31),
  result: null,
};

export const sampleWantToGo: WantToGo[] = [
  {
    id: 'sample-want-kyoto',
    what: { kind: 'city', city: kyoto },
    why: { kind: 'friend', friend: ana },
    addedAt: hoursFromNow(-90),
  },
  {
    id: 'sample-want-monte-alban',
    what: { kind: 'place', place: monteAlban },
    why: { kind: 'clip', clipId: 'sample-clip-ruins' },
    addedAt: hoursFromNow(-200),
  },
];
