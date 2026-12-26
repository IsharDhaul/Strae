// The chat of one trip, and its votes. Sample data until B6 makes it real. There are no messages
// anywhere else in the app (PRD rule 13).

import {
  DataError,
  type Answer,
  type ChatItem,
  type NewMessage,
  type Page,
  type Vote,
  type WaitingFor,
} from '../shapes';
import { me } from '../sample/people';
import { state } from '../sample/state';
import { found, onePage, respond } from '../sample/tools';
import { addToChat, carryOut, chatChanged, listenToChat, openVote, saveTrip, tripById } from '../sample/votes';

/** Newest last. Pass the cursor to load older items. */
export async function getChat(tripId: string, cursor: string | null = null): Promise<Page<ChatItem>> {
  const items = (state.chats[tripId] ?? []).map((item) =>
    item.kind === 'vote' ? { ...item, vote: voteById(item.vote.id) } : item,
  );
  return respond(onePage(items));
}

/** Calls back when anything in the chat changes; read it again with `getChat`. Returns a stop function. */
export function watchChat(tripId: string, onChange: () => void): () => void {
  return listenToChat(tripId, onChange);
}

/** Safe to call again with the same message when the first try failed. */
export async function sendMessage(tripId: string, message: NewMessage): Promise<ChatItem> {
  const items = state.chats[tripId] ?? [];
  const alreadySent = items.find((item) => item.id === message.id);
  if (alreadySent) return respond(alreadySent);
  const base = { id: message.id, sentAt: new Date().toISOString(), from: me };
  const item: ChatItem =
    message.kind === 'message'
      ? { ...base, kind: 'message', text: message.text }
      : { ...base, kind: 'clip', clip: found(state.clips.find((clip) => clip.id === message.clipId)) };
  addToChat(tripId, item);
  return respond(item);
}

/** The number on the Trips badge: open votes in every trip, never unread messages. */
export async function getOpenVoteCount(): Promise<number> {
  return respond(state.trips.reduce((total, trip) => total + trip.openVotes, 0));
}

/** Who hasn't answered yet, across every open vote in a trip. */
export async function getWaitingFor(tripId: string): Promise<WaitingFor> {
  return respond(waitingFor(tripId));
}

/**
 * "Nudge": one reminder to each person who still has votes to answer. Any member can send it.
 * Throws `too-many-tries` when these votes already had theirs.
 */
export async function nudge(tripId: string): Promise<WaitingFor> {
  if (waitingFor(tripId).nudgedAt) throw new DataError('too-many-tries');
  state.nudges = { ...state.nudges, [tripId]: new Date().toISOString() };
  return respond(waitingFor(tripId));
}

/** Can be changed until the vote closes. Throws `expired` after that. */
export async function castVote(voteId: string, answer: Answer): Promise<Vote> {
  const vote = voteById(voteId);
  if (vote.result) throw new DataError('expired');
  const ballots = vote.ballots.map((ballot) => (ballot.person.id === me.id ? { ...ballot, answer } : ballot));
  // The rule while a vote is open: more than half of all members. The 48-hour close is the server's.
  const passed = ballots.filter((ballot) => ballot.answer === 'yes').length > ballots.length / 2;
  const next: Vote = { ...vote, ballots, result: passed ? carryOut(vote) : null };
  state.votes = state.votes.map((old) => (old.id === voteId ? next : old));
  if (passed) {
    const trip = tripById(vote.tripId);
    saveTrip({ ...trip, openVotes: trip.openVotes - 1 });
  }
  chatChanged(vote.tripId);
  return respond(next);
}

/** "Put it to a vote" on one of Strae's suggestions, for the places that were ticked. One vote each. */
export async function voteOnSuggestion(tripId: string, chatItemId: string, placeIds: string[]): Promise<Vote[]> {
  const item = found((state.chats[tripId] ?? []).find((other) => other.id === chatItemId));
  if (item.kind !== 'suggestion') throw new DataError('not-found');
  const votes = placeIds.map((placeId) => {
    const { place, voteId } = found(item.places.find((suggested) => suggested.place?.id === placeId));
    return voteId ? voteById(voteId) : openVote(tripById(tripId), { kind: 'add' }, place, 'strae');
  });
  const places = item.places.map((suggested) => ({
    ...suggested,
    voteId: votes.find((vote) => vote.place?.id === suggested.place?.id)?.id ?? suggested.voteId,
  }));
  state.chats = {
    ...state.chats,
    [tripId]: (state.chats[tripId] ?? []).map((other) => (other.id === chatItemId ? { ...item, places } : other)),
  };
  chatChanged(tripId);
  return respond(votes);
}

/** After a vote passed with no room: asks the group to swap out the stop it offered. */
export async function voteOnSwap(voteId: string): Promise<Vote> {
  const vote = voteById(voteId);
  if (vote.result?.kind !== 'no-room' || !vote.result.couldReplace) throw new DataError('not-found');
  const change = { kind: 'swap' as const, replaces: vote.result.couldReplace };
  return respond(openVote(tripById(vote.tripId), change, vote.place, 'strae'));
}

function voteById(voteId: string): Vote {
  return found(state.votes.find((vote) => vote.id === voteId));
}

function waitingFor(tripId: string): WaitingFor {
  const open = state.votes.filter((vote) => vote.tripId === tripId && !vote.result);
  const people = tripById(tripId)
    .members.map((person) => ({
      person,
      votesLeft: open.filter((vote) =>
        vote.ballots.some((ballot) => ballot.person.id === person.id && ballot.answer === null),
      ).length,
    }))
    .filter(({ votesLeft }) => votesLeft > 0);
  return { openVotes: open.length, people, nudgedAt: state.nudges[tripId] ?? null };
}
