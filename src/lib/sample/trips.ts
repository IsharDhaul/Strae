import type { Person, Place, Plan, Stop, Trip, TripLikes, Vote, WantToGo } from '../shapes';
import { creditFor, sampleClips } from './clips';
import { ana, ben, cleo, me } from './people';
import { belemTower, castle, jeronimos, kyoto, lisbon, monteAlban, nameOnly, oaxaca, porto, sampleBar, senhoraDoMonte, tileMuseum } from './places';
import { dayFromNow, found, hoursFromNow, sampleLine } from './tools';

const group = [me, ana, ben, cleo];
const checkedOn = dayFromNow(-2);

function credit(clipId: string) {
  return creditFor(found(sampleClips.find((clip) => clip.id === clipId)));
}

type WayThere = NonNullable<Stop['travel']>;

/** A straight line, where the real one follows the streets. */
function walk(from: Place, to: Place, minutes: number, distanceMeters: number): WayThere {
  const routeLine = sampleLine([
    [from.latitude, from.longitude],
    [to.latitude, to.longitude],
  ]);
  return { mode: 'walk', minutes, distanceMeters, routeLine };
}

function stop(
  place: Place,
  startsAt: string,
  endsAt: string,
  travel: WayThere | null,
  euros: number,
  text: string,
  clipId: string,
  likedBy: Person[],
  vote: Stop['why']['vote'] = null,
): Stop {
  return {
    id: `sample-stop-${place.id}`,
    place,
    startsAt,
    endsAt,
    travel,
    cost: { amount: euros, currency: 'EUR', checkedOn },
    hoursNotConfirmed: place.hours === null,
    why: { text, clip: credit(clipId), likedBy, vote },
  };
}

const lisbonPlan: Plan = {
  checkedAt: hoursFromNow(-20),
  journey: [
    {
      id: 'sample-leg-train',
      mode: 'train',
      from: { kind: 'city', city: porto },
      to: { kind: 'city', city: lisbon },
      day: dayFromNow(18),
      departsAt: '08:40',
      arrivesAt: '11:50',
      serviceName: 'Sample train 120',
      fromStop: 'Porto-Campanhã',
      toStop: 'Lisboa-Santa Apolónia',
      stopCount: 5,
      passes: [
        { name: 'Coimbra', latitude: 40.2085, longitude: -8.4393 },
        { name: 'Entroncamento', latitude: 39.4622, longitude: -8.4735 },
      ],
      distanceMeters: 336000,
      routeLine: sampleLine([
        [41.1487, -8.5856],
        [40.2085, -8.4393],
        [39.4622, -8.4735],
        [38.714, -9.1226],
      ]),
      fare: { amount: 28, currency: 'EUR', checkedOn },
    },
    {
      // Inside one city, so only its stops tell the two ends apart.
      id: 'sample-leg-boat',
      mode: 'boat',
      title: 'Down the Tagus',
      from: { kind: 'city', city: lisbon },
      to: { kind: 'city', city: lisbon },
      day: dayFromNow(18),
      departsAt: '12:30',
      arrivesAt: '12:55',
      serviceName: 'Sample boat',
      fromStop: 'Sample east pier',
      toStop: 'Sample west pier',
      stopCount: 2,
      distanceMeters: 7400,
      routeLine: sampleLine([
        [38.7075, -9.122],
        [38.701, -9.16],
        [38.695, -9.2],
      ]),
      fare: { amount: 6, currency: 'EUR', checkedOn },
    },
  ],
  days: [
    {
      day: dayFromNow(18),
      stops: [
        stop(castle, '14:00', '16:00', null, 15, 'Sample: Ben liked a clip of it', 'sample-clip-castle', [ben]),
        stop(senhoraDoMonte, '18:30', '19:30', walk(castle, senhoraDoMonte, 14, 900), 0, 'Sample: from the sunrise clip you both liked', 'sample-clip-sunrise', [me, ana]),
      ],
      cost: { amount: 15, currency: 'EUR', checkedOn },
    },
    {
      day: dayFromNow(19),
      stops: [
        stop(jeronimos, '10:00', '11:30', null, 18, 'Sample: in a clip three of you liked', 'sample-clip-belem', [me, ana, cleo], {
          yes: 3,
          no: 1,
          closedAt: hoursFromNow(-140),
        }),
        stop(belemTower, '12:00', '13:00', walk(jeronimos, belemTower, 15, 1100), 15, 'Sample: in the same clip, a short walk away', 'sample-clip-belem', [me, ana, cleo]),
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
    contributorIds: [ana.id],
    joinedAt: {
      [me.id]: hoursFromNow(-24 * 42),
      [ana.id]: hoursFromNow(-24 * 41),
      [ben.id]: hoursFromNow(-24 * 39),
      [cleo.id]: hoursFromNow(-30),
    },
    budget: { amount: 600, currency: 'USD' },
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
    contributorIds: [],
    joinedAt: { [me.id]: hoursFromNow(-24 * 6) },
    // No dates yet, so nothing to work it out from.
    budget: null,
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

/** A vote on a bar, with one of each kind of yes. */
export const sampleBarVote: Vote = {
  ...sampleVote,
  id: 'sample-vote-bar',
  place: sampleBar,
  proposedBy: ben,
  ballots: [
    { person: me, answer: null },
    { person: ana, answer: 'yes-without-me' },
    { person: ben, answer: 'yes' },
    { person: cleo, answer: null },
  ],
};
/** The same vote, as someone under 18 receives it. */
export const sampleBarVoteUnder18: Vote = { ...sampleBarVote, place: nameOnly(sampleBar) };

/** For the Lisbon trip. */
export const sampleTripLikes: TripLikes = {
  places: [
    { place: jeronimos, likedBy: [me, ana, cleo], clips: [credit('sample-clip-belem')] },
    { place: belemTower, likedBy: [me, ana, cleo], clips: [credit('sample-clip-belem')] },
    { place: senhoraDoMonte, likedBy: [me, ana], clips: [credit('sample-clip-sunrise')] },
    { place: castle, likedBy: [ben], clips: [credit('sample-clip-castle')] },
  ],
  members: [
    { person: me, likedClips: 2 },
    { person: ana, likedClips: 2 },
    { person: ben, likedClips: 1 },
    { person: cleo, likedClips: 1 },
  ],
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
    why: { kind: 'clip', clip: credit('sample-clip-ruins') },
    addedAt: hoursFromNow(-200),
  },
];
