// The chat of one trip, and its votes. Real, except `voteOnSwap`, which waits for the planner (C8).
// There are no messages anywhere else in the app (PRD rule 13).

import { readClips } from '../clips';
import { ask, askCount, myId } from '../request';
import { PERSON, PLACE, toPerson, toPersonOrNull, toPlaceOr18Plus, toPrice } from '../rows';
import {
  DataError,
  type Answer,
  type ChatItem,
  type NewMessage,
  type Page,
  type Vote,
  type WaitingFor,
} from '../shapes';
import { supabase } from '../supabase';
import { readVotes } from '../votes';

const PAGE = 50;

/** Newest last. Pass the cursor to load older items. */
export async function getChat(tripId: string, cursor: string | null = null): Promise<Page<ChatItem>> {
  let request = supabase
    .from('chat_messages')
    .select(ITEM)
    .eq('trip_id', tripId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(PAGE);
  if (cursor !== null) {
    // Votes opened together share a moment, so the ID settles which of them comes first.
    const [sentAt, id] = cursor.split('|');
    request = request.or(`created_at.lt."${sentAt}",and(created_at.eq."${sentAt}",id.lt.${id})`);
  }
  const rows = await ask(request);
  const oldest = rows[rows.length - 1];
  return {
    items: await toItems(rows.reverse()),
    nextCursor: rows.length === PAGE ? `${oldest.created_at}|${oldest.id}` : null,
  };
}

let watching = 0;

/** Calls back when anything in the chat changes; read it again with `getChat`. Returns a stop function. */
export function watchChat(tripId: string, onChange: () => void): () => void {
  const ofTrip = { event: '*', schema: 'public', filter: `trip_id=eq.${tripId}` } as const;
  // The same chat can be open twice, and each needs its own channel.
  watching += 1;
  const channel = supabase
    .channel(`chat:${tripId}:${watching}`)
    .on('postgres_changes', { ...ofTrip, table: 'chat_messages' }, onChange)
    .on('postgres_changes', { ...ofTrip, table: 'trip_polls' }, onChange)
    // An answer doesn't say which trip it is for. The access rules keep it to the user's own trips.
    .on('postgres_changes', { event: '*', schema: 'public', table: 'poll_votes' }, onChange)
    .subscribe((status) => {
      // Also after a lost connection comes back, for whatever was missed in between.
      if (status === 'SUBSCRIBED') onChange();
    });
  return () => {
    void supabase.removeChannel(channel);
  };
}

/** Safe to call again with the same message when the first try failed. */
export async function sendMessage(tripId: string, message: NewMessage): Promise<ChatItem> {
  const row = {
    id: message.id,
    trip_id: tripId,
    sender_id: await myId(),
    kind: message.kind,
    body: message.kind === 'message' ? message.text : null,
    clip_id: message.kind === 'clip' ? message.clipId : null,
  };
  const { error, status } = await supabase.from('chat_messages').insert(row);
  // 23505: the first try did arrive.
  if (error?.code !== '23505') await ask(Promise.resolve({ data: null, error, status }));
  const saved = await ask(supabase.from('chat_messages').select(ITEM).eq('id', message.id).single());
  const [item] = await toItems([saved]);
  if (!item) throw new DataError('not-found');
  return item;
}

/** The number on the Trips badge: open votes in every trip, never unread messages. */
export async function getOpenVoteCount(): Promise<number> {
  return askCount(supabase.from('trip_polls').select('*', { count: 'exact', head: true }).eq('status', 'open'));
}

/** Who hasn't answered yet, across every open vote in a trip. */
export async function getWaitingFor(tripId: string): Promise<WaitingFor> {
  const [polls, members] = await Promise.all([
    ask(
      supabase
        .from('trip_polls')
        .select('nudged_at, answers:poll_votes(user_id)')
        .eq('trip_id', tripId)
        .eq('status', 'open'),
    ),
    ask(
      supabase
        .from('trip_members')
        .select(`person:people!trip_members_user_id_fkey(${PERSON})`)
        .eq('trip_id', tripId)
        .order('joined_at')
        .order('user_id'),
    ),
  ]);
  const people = members
    .map(({ person: row }) => {
      const person = toPerson(row);
      const votesLeft = polls.filter(({ answers }) => !answers.some((answer) => answer.user_id === person.id)).length;
      return { person, votesLeft };
    })
    .filter(({ votesLeft }) => votesLeft > 0);
  // A vote opened since the last reminder can still have its own.
  const nudges = polls.map((poll) => poll.nudged_at);
  const nudgedAt = nudges.includes(null) ? null : (nudges.sort().at(-1) ?? null);
  return { openVotes: polls.length, people, nudgedAt };
}

/**
 * "Nudge": one reminder to each person who still has votes to answer. Any member can send it.
 * Throws `too-many-tries` when these votes already had theirs.
 */
export async function nudge(tripId: string): Promise<WaitingFor> {
  await ask(supabase.rpc('nudge_voters', { trip_id: tripId }));
  return getWaitingFor(tripId);
}

/** Can be changed until the vote closes. Throws `expired` after that. */
export async function castVote(voteId: string, answer: Answer): Promise<Vote> {
  // No real place has a `minimumAge` yet, so no screen offers this on a real vote.
  if (answer === 'yes-without-me') throw new DataError('failed', '"Yes, go without me" waits for the database (B13)');
  await ask(supabase.rpc('cast_vote', { poll_id: voteId, answer }));
  return readVote(voteId);
}

/** "Put it to a vote" on one of Strae's suggestions, for the places that were ticked. One vote each. */
export async function voteOnSuggestion(tripId: string, chatItemId: string, placeIds: string[]): Promise<Vote[]> {
  const voteIds: string[] = [];
  // One after the other, because each waits for the trip anyway.
  for (const placeId of placeIds) {
    voteIds.push(await ask(supabase.rpc('propose_suggestion', { message_id: chatItemId, place_id: placeId })));
  }
  return readVotes(voteIds);
}

/**
 * After a vote passed with no room: asks the group to swap out the stop it offered. Only the planner
 * can say there is no room, so until it exists there is nothing to swap (C8).
 */
export async function voteOnSwap(voteId: string): Promise<Vote> {
  throw new DataError('failed', 'Swapping a stop waits for the planner');
}

// ---------- Helpers ----------

const ITEM = `id, kind, body, clip_id, poll_id, day, created_at, sender:people!chat_messages_sender_id_fkey(${PERSON}), suggested:suggestion_places(poll_id, place:places(${PLACE}, cost_amount, cost_currency, cost_checked_on))` as const;

type ItemRow = {
  id: string;
  kind: 'message' | 'clip' | 'vote' | 'suggestion' | 'joined';
  body: string | null;
  clip_id: string | null;
  poll_id: string | null;
  day: string | null;
  created_at: string;
  sender: Parameters<typeof toPersonOrNull>[0];
  suggested: {
    poll_id: string | null;
    place:
      | (NonNullable<Parameters<typeof toPlaceOr18Plus>[0]> & {
          cost_amount: number | null;
          cost_currency: string | null;
          cost_checked_on: string | null;
        })
      | null;
  }[];
};

/** Leaves out a clip that has been taken down, and the line about someone who deleted their account. */
async function toItems(rows: ItemRow[]): Promise<ChatItem[]> {
  const [clips, votes] = await Promise.all([
    readClips([...new Set(rows.flatMap((row) => row.clip_id ?? []))]),
    readVotes(rows.flatMap((row) => row.poll_id ?? [])),
  ]);
  return rows.flatMap((row): ChatItem[] => {
    const base = { id: row.id, sentAt: row.created_at };
    const from = toPersonOrNull(row.sender);
    switch (row.kind) {
      case 'message':
        return [{ ...base, kind: 'message', from, text: row.body ?? '' }];
      case 'clip': {
        const clip = clips.find((other) => other.id === row.clip_id);
        return clip ? [{ ...base, kind: 'clip', from, clip }] : [];
      }
      case 'vote': {
        const vote = votes.find((other) => other.id === row.poll_id);
        return vote ? [{ ...base, kind: 'vote', vote }] : [];
      }
      case 'joined':
        return from ? [{ ...base, kind: 'joined', person: from }] : [];
      case 'suggestion':
        return [
          {
            ...base,
            kind: 'suggestion',
            places: row.suggested.map(({ place, poll_id: voteId }) => ({
              place: toPlaceOr18Plus(place),
              price: place && toPrice(place.cost_amount, place.cost_currency, place.cost_checked_on),
              voteId,
            })),
            day: row.day ?? '',
            // The words can name a place, so a reader who may not see one gets none of them.
            text: row.suggested.some(({ place }) => place === null) ? '' : (row.body ?? ''),
          },
        ];
    }
  });
}

async function readVote(voteId: string): Promise<Vote> {
  const [vote] = await readVotes([voteId]);
  if (!vote) throw new DataError('not-found');
  return vote;
}
