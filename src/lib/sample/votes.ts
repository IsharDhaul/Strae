// How the sample opens votes and changes plans, shared by trips.ts and chat.ts. It stands in for
// the `cast-vote` function and the planner, and checks none of what they will.

import { VOTE_HOURS, type ChatItem, type ClipCredit, type Person, type Place, type PlaceOr18Plus, type Plan, type Stop, type Trip, type Vote, type VoteResult } from '../shapes';
import { creditFor } from './clips';
import { state } from './state';
import { dayFromNow, daysBetween, found, hoursFromNow, newId } from './tools';

type Listener = () => void;
const listeners = new Map<string, Set<Listener>>();

export function listenToChat(tripId: string, onChange: Listener): () => void {
  const watching = listeners.get(tripId) ?? new Set();
  listeners.set(tripId, watching.add(onChange));
  return () => {
    watching.delete(onChange);
  };
}

export function chatChanged(tripId: string) {
  listeners.get(tripId)?.forEach((onChange) => onChange());
}

/** Null when there was no clip, or it has been taken down. */
export function creditOf(clipId: string | null): ClipCredit | null {
  const clip = state.clips.find((other) => other.id === clipId);
  return clip ? creditFor(clip) : null;
}

export function tripById(tripId: string): Trip {
  return found(state.trips.find((trip) => trip.id === tripId));
}

export function saveTrip(changed: Trip): Trip {
  const trip = { ...changed, ideaCount: changed.ideas.length };
  state.trips = state.trips.map((old) => (old.id === trip.id ? trip : old));
  return trip;
}

export function addToChat(tripId: string, item: ChatItem) {
  state.chats = { ...state.chats, [tripId]: [...(state.chats[tripId] ?? []), item] };
  chatChanged(tripId);
}

/** A person's own proposal counts as their yes. Strae has no vote. */
export function openVote(
  trip: Trip,
  change: Vote['change'],
  place: PlaceOr18Plus,
  proposedBy: Person | 'strae',
  clipId: string | null = null,
): Vote {
  const vote: Vote = {
    id: newId('vote'),
    tripId: trip.id,
    change,
    place,
    clipId,
    proposedBy,
    ballots: trip.members.map((person) => ({
      person,
      answer: proposedBy !== 'strae' && person.id === proposedBy.id ? 'yes' : null,
    })),
    closesAt: hoursFromNow(VOTE_HOURS),
    result: null,
  };
  state.votes = [...state.votes, vote];
  const latest = tripById(trip.id);
  saveTrip({ ...latest, openVotes: latest.openVotes + 1 });
  addToChat(trip.id, { id: newId('chat'), sentAt: new Date().toISOString(), kind: 'vote', vote });
  return vote;
}

/** Makes the change a passed vote asked for. */
export function carryOut({ change, place, tripId, clipId, proposedBy }: Vote): VoteResult {
  if (change.kind === 'remove') {
    takeOut(tripId, change.stopId);
    return { kind: 'removed' };
  }
  if (change.kind === 'swap') takeOut(tripId, change.replaces.id);
  // The sample person is an adult, so every place is there.
  return putIn(tripId, found(place ?? undefined), 'Sample: the group voted for it', clipId, proposedBy);
}

export function takeOut(tripId: string, stopId: string): Trip {
  const trip = tripById(tripId);
  if (!trip.plan) return trip;
  const days = trip.plan.days.map((day) => ({ ...day, stops: day.stops.filter((stop) => stop.id !== stopId) }));
  return saveTrip({ ...trip, plan: { ...trip.plan, days } });
}

/**
 * Puts a place first on the emptiest day, or in the trip's ideas when it has no dates. The sample
 * never runs out of room, so it never answers `no-room`.
 */
export function putIn(
  tripId: string,
  place: Place,
  text: string,
  clipId: string | null,
  addedBy: Person | 'strae' | null,
): VoteResult {
  const trip = tripById(tripId);
  const plan = trip.plan ?? emptyPlan(trip);
  if (!plan) {
    if (!trip.ideas.some((idea) => idea.place?.id === place.id)) {
      saveTrip({ ...trip, ideas: [...trip.ideas, { id: newId('idea'), place, clipId, addedBy }] });
    }
    return { kind: 'kept-as-idea' };
  }
  const emptiest = plan.days.reduce((best, day) => (day.stops.length < best.stops.length ? day : best));
  const startsAt = '09:00';
  const stop: Stop = {
    id: newId('stop'),
    place,
    startsAt,
    endsAt: '10:00',
    travel: null,
    cost: null,
    hoursNotConfirmed: place.hours === null,
    why: { text, clip: creditOf(clipId), likedBy: [], vote: null },
  };
  const days = plan.days.map((day) => (day === emptiest ? { ...day, stops: [stop, ...day.stops] } : day));
  saveTrip({ ...trip, plan: { ...plan, days } });
  return { kind: 'placed', day: emptiest.day, startsAt };
}

function emptyPlan({ startsOn, endsOn }: Trip): Plan | null {
  if (!startsOn || !endsOn) return null;
  const first = daysBetween(dayFromNow(0), startsOn) - 1;
  const days = Array.from({ length: daysBetween(startsOn, endsOn) }, (_, index) => ({
    day: dayFromNow(first + index),
    stops: [],
    cost: null,
  }));
  return { checkedAt: hoursFromNow(0), journey: [], days };
}
