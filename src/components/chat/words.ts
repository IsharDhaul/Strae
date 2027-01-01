// What a trip's chat says about votes, people and times.

import { clock, firstName, moneyText, peopleNames, shortDay, weekdayName } from '@/components/trip/words';
import { joined } from '@/components/trips/words';
import { localDay, today } from '@/lib/dates';
import { VOTE_HOURS, type Answer, type Person, type Price, type Timestamp, type Trip, type Vote } from '@/lib/shapes';

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

export const hiddenPlace = 'This place is 18+';
export const someoneGone = 'Someone who left';

/** "Today", "Sunday", then "12 Feb" once a weekday could mean two days. */
export function dayLine(sentAt: Timestamp): string {
  const day = localDay(sentAt);
  const daysAgo = Math.round((Date.parse(today()) - Date.parse(day)) / DAY_MS);
  if (daysAgo <= 0) return 'Today';
  return daysAgo < 7 ? weekdayName(day) : shortDay(day);
}

export const senderName = (person: Person | null) => (person ? firstName(person) : someoneGone);

// ---------- A vote ----------

/** "Maya wants to add" */
export function askLine({ change, proposedBy }: Vote, myId: string | null): string {
  const what = change.kind === 'swap' ? 'swap in' : change.kind;
  if (proposedBy === 'strae') return `Strae suggests: ${what}`;
  if (proposedBy?.id === myId) return `You want to ${what}`;
  return `${senderName(proposedBy)} wants to ${what}`;
}

export const yesLabel: Record<Vote['change']['kind'], string> = {
  add: 'Yes, add it',
  remove: 'Yes, remove it',
  swap: 'Yes, swap it',
};

/** "Yes, I'm in", "Yes, go without me" and "No". Only for adding a bar or club (PRD section 6.3). */
export const hasThreeAnswers = ({ change, place }: Vote) => change.kind === 'add' && place?.minimumAge !== undefined;

/**
 * Who is asked. Someone under 18 isn't asked about a casino or adult venue, so they aren't counted on
 * their own card (11.13). The server still counts every member.
 */
export const askedBallots = ({ place, ballots }: Vote, myId: string | null): Vote['ballots'] =>
  place ? ballots : ballots.filter(({ person }) => person.id !== myId);

/** Both kinds of yes count the same. */
export const isYes = (answer: Answer | null) => answer === 'yes' || answer === 'yes-without-me';

export const yesCount = (ballots: Vote['ballots']) => ballots.filter(({ answer }) => isYes(answer)).length;

const countOf = (ballots: Vote['ballots'], answer: 'no' | null) => ballots.filter((ballot) => ballot.answer === answer).length;

/** "2 yes · 2 still to vote" */
export function countLine(ballots: Vote['ballots']): string {
  const no = countOf(ballots, 'no');
  const left = countOf(ballots, null);
  return joined(`${yesCount(ballots)} yes`, no > 0 ? `${no} no` : null, left > 0 ? `${left} still to vote` : null);
}

/** "Closes in 46 h", then "Closes in 12 min" */
export function closesLine(closesAt: Timestamp, now: number): string {
  const left = Date.parse(closesAt) - now;
  if (left <= 0) return 'Closing now';
  return left < HOUR_MS ? `Closes in ${Math.ceil(left / MINUTE_MS)} min` : `Closes in ${Math.floor(left / HOUR_MS)} h`;
}

export const hasPassed = ({ result }: Vote) => result !== null && result.kind !== 'left-as-is';

/** "Passed, 3 of 4". When time ran out first, the votes cast decided, so those are what it counts. */
export function resultLine(vote: Vote, ballots: Vote['ballots']): string {
  const yes = yesCount(ballots);
  const no = countOf(ballots, 'no');
  if (hasPassed(vote)) return yes * 2 > ballots.length ? `Passed, ${yes} of ${ballots.length}` : `Passed, ${yes} yes and ${no} no`;
  if (yes + no === 0) return 'Nobody voted';
  return yes === no ? `A tie, ${yes} yes and ${no} no` : `Didn’t pass, ${yes} yes and ${no} no`;
}

/** Where the place went: "In the plan: Saturday, 18:10, before Al Squero". */
export function outcomeLine({ result, change, place }: Vote, trip: Trip | null): string | null {
  switch (result?.kind) {
    case 'placed': {
      const stops = trip?.plan?.days.find(({ day }) => day === result.day)?.stops ?? [];
      const next = stops.find(({ startsAt }) => startsAt > result.startsAt)?.place;
      const at = `In the plan: ${weekdayName(result.day)}, ${clock(result.startsAt)}`;
      return place && next ? `${at}, before ${next.name}` : at;
    }
    case 'kept-as-idea':
      return 'In the trip’s ideas';
    case 'no-room':
      return 'No day has room for it yet';
    case 'removed':
      return 'Taken out of the plan';
    case 'left-as-is':
      return change.kind === 'add' ? 'Left out' : 'The plan stays as it was';
    case undefined:
      return null;
  }
}

/** The line in the chat when a vote passes in front of you. Null when the card says enough. */
export function passedLine({ result, place }: Vote): string | null {
  if (!place) return null;
  if (result?.kind === 'placed') return `${place.name} passed and is in ${weekdayName(result.day)}’s plan`;
  if (result?.kind === 'kept-as-idea') return `${place.name} passed and is in the trip’s ideas`;
  return null;
}

/** "Started by Maya, 2 h ago". A vote is open for a fixed time, so when it closes says when it began. */
export function startedLine({ proposedBy, closesAt }: Vote, myId: string | null, now: number): string {
  const by = proposedBy === 'strae' ? 'Strae' : proposedBy?.id === myId ? 'you' : proposedBy ? firstName(proposedBy) : 'someone who left';
  const began = Date.parse(closesAt) - VOTE_HOURS * HOUR_MS;
  const minutes = Math.max(0, Math.floor((now - began) / MINUTE_MS));
  if (minutes < 1) return `Started by ${by}, just now`;
  if (minutes < 60) return `Started by ${by}, ${minutes} min ago`;
  if (minutes < 48 * 60) return `Started by ${by}, ${Math.floor(minutes / 60)} h ago`;
  return `Started by ${by}, on ${shortDay(localDay(new Date(began).toISOString()))}`;
}

export const passesLine = (people: number) => `When more than half say yes: ${Math.floor(people / 2) + 1} of ${people}`;

// ---------- Places ----------

/** Says where a place already is on this trip, so nobody adds it twice. Null when it isn't on it. */
export function placeFinder(trip: Trip | null, votes: Vote[]): (placeId: string) => string | null {
  const planned = new Set(trip?.plan?.days.flatMap(({ stops }) => stops.map(({ place }) => place?.id)));
  const ideas = new Set(trip?.ideas.map(({ place }) => place?.id));
  const inVote = new Set(votes.flatMap(({ place, result }) => (result === null ? [place?.id] : [])));
  return (id) => (inVote.has(id) ? 'In a vote' : planned.has(id) ? 'In the plan' : ideas.has(id) ? 'In the ideas' : null);
}

/** "Liked by Jonah and you" */
export const likedBy = (people: Person[], myId: string | null) => `Liked by ${peopleNames(people, myId)}`;

export const priceText = (price: Price | null) =>
  price && (price.amount === 0 ? 'free' : `about ${moneyText(price)}`);
