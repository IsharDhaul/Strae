// The chats of the sample trips, so every S8 screen can be opened without an account. They live in
// memory and start again with the app. Everyone but you answers a new vote by themselves after a few
// seconds, which is how a card is seen changing while you watch it.

import type { ChatSource, LikedPlace } from '@/components/chat/chat-source';
import { hasThreeAnswers, yesCount } from '@/components/chat/words';
import { changeSample, readerOf, readSample, seenBy } from '@/components/trip/sample-trips';
import { fitsHours } from '@/components/trip/words';
import { sampleClips } from '@/lib/sample/clips';
import { ana, ben, cleo, me } from '@/lib/sample/people';
import { estrela, sampleCasino, sampleClub, sampleJazzBar, sampleLateBar, sampleNightlife, samplePlaces, tileMuseum } from '@/lib/sample/places';
import { dayFromNow, hoursFromNow, newId, onePage, respond } from '@/lib/sample/tools';
import { sampleBarVote, sampleTripLikes, sampleVote, sampleWantToGo } from '@/lib/sample/trips';
import {
  DataError,
  VOTE_HOURS,
  type Answer,
  type ChatItem,
  type Person,
  type Place,
  type PlaceOr18Plus,
  type Stop,
  type Trip,
  type Vote,
  type VoteResult,
} from '@/lib/shapes';

/** How long the made-up people take to answer. */
const ANSWERS_AFTER_MS = 4000;

const message = (id: string, hours: number, from: Person, text: string): ChatItem => ({
  id: `sample-chat-${id}`,
  sentAt: hoursFromNow(hours),
  kind: 'message',
  from,
  text: `Sample: ${text}`,
});

const talk = (): ChatItem[] => [
  { id: 'sample-chat-joined', sentAt: hoursFromNow(-54), kind: 'joined', person: cleo },
  message('train', -53, ana, 'who is booking the train from Porto'),
  message('booked', -52.9, me, 'On it. The 8:40 gets in at 11:50'),
  message('rooms', -52.5, ben, 'perfect. I’ll sort the rooms'),
  message('near', -52.4, ben, 'somewhere near the castle'),
  { id: 'sample-chat-clip', sentAt: hoursFromNow(-18), kind: 'clip', from: ben, clip: sampleClips[4] },
];

const voteCard = (vote: Vote, sentAt: string): ChatItem => ({ id: `chat-${vote.id}`, sentAt, kind: 'vote', vote });

/** `tilesVoteId` shows a place that is already in a vote. */
const suggestion = (tilesVoteId: string | null): ChatItem => ({
  id: 'sample-chat-suggestion',
  sentAt: hoursFromNow(-0.5),
  kind: 'suggestion',
  places: [
    { place: estrela, price: { amount: 0, currency: 'EUR', checkedOn: dayFromNow(-2) }, voteId: null },
    { place: tileMuseum, price: { amount: 8, currency: 'EUR', checkedOn: dayFromNow(-2) }, voteId: tilesVoteId },
  ],
  day: dayFromNow(20),
  text: 'Sample: your last day is free. The park is an easy walk from the centre.',
});

/** Votes on a casino, a 21+ club and an 18+ bar, as the person on that trip gets them (11.13). */
function nightlifeChat(tripId: string): ChatItem[] {
  const reader = readerOf(tripId) ?? 'adult';
  const votes: Vote[] = [
    {
      ...sampleBarVote,
      id: 'sample-vote-casino',
      place: sampleCasino,
      ballots: sampleBarVote.ballots.map((ballot) => (ballot.answer ? { ...ballot, answer: 'yes' } : ballot)),
    },
    { ...sampleBarVote, id: 'sample-vote-club', place: sampleClub },
    sampleBarVote,
  ];
  return [
    ...talk(),
    message('late', -17.1, ben, 'one for after dinner'),
    ...votes.map((vote, index) => voteCard({ ...vote, place: vote.place && seenBy(reader, vote.place) }, hoursFromNow(-17 + index * 0.1))),
    suggestion(null),
  ];
}

const makeChats = (): Record<string, ChatItem[]> => {
  const open = [...talk(), message('tiles', -17.1, ana, 'tiles, anyone?'), voteCard(sampleVote, hoursFromNow(-17)), suggestion(sampleVote.id)];
  return {
    sample: open,
    'sample-member': nightlifeChat('sample-member'),
    'sample-nightlife': nightlifeChat('sample-nightlife'),
    'sample-all-under-18': nightlifeChat('sample-all-under-18'),
    'sample-alone': [],
    'sample-no-plan': open,
    'sample-offline': open,
    'sample-no-signal': open,
  };
};

let chats = makeChats();
/** What already failed once on `sample-no-signal`, so trying again works. */
const failedOnce = new Set<string>();
const listeners = new Map<string, Set<() => void>>();

export function resetSampleChats() {
  chats = makeChats();
  failedOnce.clear();
}

/** A vote on taking a stop out of the plan. */
export function openSampleRemoval(tripId: string, stopId: string): Vote[] {
  const stop = stopsOf(readSample(tripId)).find(({ id }) => id === stopId);
  return stop ? [openVote(tripId, { kind: 'remove', stopId }, stop.place, me)] : [];
}

export const sampleChatSource: ChatSource = {
  async getChat(tripId) {
    await respond(undefined);
    if (tripId === 'sample-offline') throw new DataError('offline');
    return onePage(chats[tripId]);
  },
  watchChat(tripId, onChange) {
    const watching = listeners.get(tripId) ?? new Set();
    listeners.set(tripId, watching.add(onChange));
    return () => {
      watching.delete(onChange);
    };
  },
  async sendMessage(tripId, { id, ...what }) {
    await respond(undefined);
    failFirst(tripId, id);
    const base = { id, sentAt: new Date().toISOString(), from: me };
    const item: ChatItem =
      what.kind === 'message'
        ? { ...base, kind: 'message', text: what.text }
        : { ...base, kind: 'clip', clip: sampleClips.find((clip) => clip.id === what.clipId) ?? sampleClips[0] };
    if (!chats[tripId].some((other) => other.id === id)) add(tripId, item);
    return item;
  },
  async castVote(voteId, answer) {
    await respond(undefined);
    const tripId = tripOf(voteId);
    failFirst(tripId, voteId);
    return answerVote(tripId, voteId, me, answer);
  },
  async voteOnSuggestion(tripId, chatItemId, placeIds) {
    await respond(undefined);
    failFirst(tripId, chatItemId);
    const votes: Vote[] = [];
    for (const placeId of placeIds) {
      const place = samplePlaces.find(({ id }) => id === placeId);
      if (!place) continue;
      const vote = openVote(tripId, { kind: 'add' }, place, 'strae');
      votes.push(vote);
      edit(tripId, (item) =>
        item.id === chatItemId && item.kind === 'suggestion'
          ? { ...item, places: item.places.map((other) => (other.place?.id === placeId ? { ...other, voteId: vote.id } : other)) }
          : item,
      );
    }
    return votes;
  },
  async addPlaces(tripId, placeIds, clipId) {
    await respond(undefined);
    failFirst(tripId, placeIds.join());
    const places = placesToAdd(tripId).filter(({ id }) => placeIds.includes(id));
    if (places.length < placeIds.length) throw new DataError('not-allowed');
    if (readSample(tripId).members.length > 1) {
      return { kind: 'vote', votes: places.map((place) => openVote(tripId, { kind: 'add' }, place, me, clipId)) };
    }
    places.forEach((place) => keepAsIdea(tripId, place, me));
    return { kind: 'done', trip: readSample(tripId) };
  },
  getLikedPlaces(tripId) {
    if (readSample(tripId).members.length < 2) return respond([]);
    const reader = readerOf(tripId);
    const nights = reader
      ? [sampleJazzBar, sampleLateBar, sampleCasino].map((place): LikedPlace => ({ place: seenBy(reader, place), likedBy: [ana, ben], clips: [] }))
      : [];
    return respond([{ place: estrela, likedBy: [ana, ben], clips: [] }, ...nights, ...sampleTripLikes.places]);
  },
  getWantToGo: () => respond(sampleWantToGo),
  searchPlaces: (text, cityId, tripId) =>
    respond(
      placesToAdd(tripId).filter(
        (place) => place.city.id === cityId && place.name.toLowerCase().includes(text.toLowerCase()),
      ),
    ),
};

// ---------- Helpers ----------

/** Someone under 18 never finds a bar or club, and can't add one. */
const placesToAdd = (tripId: string): Place[] =>
  readerOf(tripId) === 'adult' ? [...samplePlaces, ...sampleNightlife, sampleCasino] : samplePlaces;

function changed(tripId: string) {
  listeners.get(tripId)?.forEach((onChange) => onChange());
}

function add(tripId: string, item: ChatItem) {
  chats = { ...chats, [tripId]: [...chats[tripId], item] };
  changed(tripId);
}

function edit(tripId: string, change: (item: ChatItem) => ChatItem) {
  chats = { ...chats, [tripId]: chats[tripId].map(change) };
  const openVotes = chats[tripId].filter((item) => item.kind === 'vote' && item.vote.result === null).length;
  changeSample(tripId, (trip) => ({ ...trip, openVotes }));
  changed(tripId);
}

function failFirst(tripId: string, what: string) {
  if (tripId !== 'sample-no-signal' || failedOnce.has(what)) return;
  failedOnce.add(what);
  throw new DataError('offline');
}

/** Several sample trips start with the same vote, so the one being looked at is the one meant. */
function tripOf(voteId: string): string {
  const holds = Object.keys(chats).filter((tripId) => findVote(tripId, voteId));
  const tripId = holds.find((id) => (listeners.get(id)?.size ?? 0) > 0) ?? holds[0];
  if (!tripId) throw new DataError('not-found');
  return tripId;
}

function findVote(tripId: string, voteId: string): Vote | undefined {
  return chats[tripId].flatMap((item) => (item.kind === 'vote' && item.vote.id === voteId ? [item.vote] : []))[0];
}

function openVote(
  tripId: string,
  change: Vote['change'],
  place: PlaceOr18Plus,
  proposedBy: Person | 'strae',
  clipId: string | null = null,
): Vote {
  const { members } = readSample(tripId);
  const vote: Vote = {
    id: newId('vote'),
    tripId,
    change,
    place,
    clipId,
    proposedBy,
    ballots: members.map((person) => ({ person, answer: proposedBy !== 'strae' && proposedBy.id === person.id ? 'yes' : null })),
    closesAt: hoursFromNow(VOTE_HOURS),
    result: null,
  };
  add(tripId, voteCard(vote, new Date().toISOString()));
  edit(tripId, (item) => item);
  members
    .filter(({ id }) => id !== me.id)
    .slice(0, 2)
    .forEach((person, index) => {
      setTimeout(() => {
        // Leaving the sample trip starts its chat again, and this vote is gone then.
        if (findVote(tripId, vote.id)?.result !== null) return;
        // The second one shows that both kinds of yes count.
        answerVote(tripId, vote.id, person, hasThreeAnswers(vote) && index === 1 ? 'yes-without-me' : 'yes');
      }, ANSWERS_AFTER_MS * (index + 1));
    });
  return vote;
}

function answerVote(tripId: string, voteId: string, person: Person, answer: Answer): Vote {
  const old = findVote(tripId, voteId);
  if (!old) throw new DataError('not-found');
  if (old.result) throw new DataError('expired');
  const ballots = old.ballots.map((ballot) => (ballot.person.id === person.id ? { ...ballot, answer } : ballot));
  const vote = { ...old, ballots, result: yesCount(ballots) * 2 > ballots.length ? carryOut(tripId, old) : null };
  edit(tripId, (item) => (item.kind === 'vote' && item.vote.id === voteId ? { ...item, vote } : item));
  return vote;
}

const stopsOf = (trip: Trip) => trip.plan?.days.flatMap(({ stops }) => stops) ?? [];

function carryOut(tripId: string, { change, place, proposedBy }: Vote): VoteResult {
  if (change.kind === 'remove') {
    changeSample(tripId, (trip) => withStops(trip, (stops) => stops.filter(({ id }) => id !== change.stopId)));
    return { kind: 'removed' };
  }
  if (!place) return { kind: 'left-as-is' };
  const spot = readSample(tripId).plan ? freeSpot(readSample(tripId), place) : null;
  if (spot) {
    const stop: Stop = {
      id: newId('stop'),
      place,
      startsAt: spot.startsAt,
      endsAt: spot.endsAt,
      travel: null,
      cost: null,
      hoursNotConfirmed: place.hours === null,
      why: { text: 'Sample: the group voted for it', clip: null, likedBy: [], vote: null },
    };
    changeSample(tripId, (trip) =>
      withStops(trip, (stops, day) =>
        day === spot.day ? [...stops, stop].sort((a, b) => a.startsAt.localeCompare(b.startsAt)) : stops,
      ),
    );
    return { kind: 'placed', day: spot.day, startsAt: spot.startsAt };
  }
  if (readSample(tripId).plan) return { kind: 'no-room', couldReplace: null };
  keepAsIdea(tripId, place, proposedBy);
  return { kind: 'kept-as-idea' };
}

function withStops(trip: Trip, change: (stops: Stop[], day: string) => Stop[]): Trip {
  if (!trip.plan) return trip;
  return { ...trip, plan: { ...trip.plan, days: trip.plan.days.map((day) => ({ ...day, stops: change(day.stops, day.day) })) } };
}

/** Stands in for the planner, with only two of its rules: opening hours and no overlap. */
function freeSpot(trip: Trip, place: Place) {
  const evening = [{ startsAt: '21:30', endsAt: '23:00' }];
  const daytime = [
    { startsAt: '16:30', endsAt: '17:45' },
    { startsAt: '14:30', endsAt: '15:45' },
    { startsAt: '11:00', endsAt: '12:15' },
  ];
  const times = place.kind === 'nightlife' ? evening : daytime;
  for (const { day, stops } of trip.plan?.days ?? []) {
    const free = times.find(
      ({ startsAt, endsAt }) =>
        fitsHours(place.hours, day, startsAt, endsAt) &&
        !stops.some((stop) => stop.startsAt < endsAt && startsAt < stop.endsAt),
    );
    if (free) return { day, ...free };
  }
  return null;
}

function keepAsIdea(tripId: string, place: Place, addedBy: Person | 'strae' | null) {
  changeSample(tripId, (trip) => {
    if (trip.ideas.some((idea) => idea.place?.id === place.id)) return trip;
    const ideas = [...trip.ideas, { id: newId('idea'), place, clipId: null, addedBy }];
    return { ...trip, ideas, ideaCount: ideas.length };
  });
}
