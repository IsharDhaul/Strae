// Reads a trip's votes, for both trips.ts and chat.ts in src/lib/data/. The database opens, counts
// and closes them.
import { ask } from './request';
import { PERSON, PLACE, toPerson, toPersonOrNull, toPlaceOr18Plus } from './rows';
import { DataError, type Person, type Vote, type VoteResult } from './shapes';
import { supabase } from './supabase';

/** In the order the IDs came. */
export async function readVotes(voteIds: string[]): Promise<Vote[]> {
  if (voteIds.length === 0) return [];
  const rows = await ask(
    supabase
      .from('trip_polls')
      .select(
        `id, trip_id, kind, trip_item_id, clip_id, is_from_strae, status, result, result_day, result_starts_at, closes_at, place:places!trip_polls_place_id_fkey(${PLACE}), proposer:people!trip_polls_proposed_by_fkey(${PERSON}), answers:poll_votes(user_id, answer)`,
      )
      .in('id', voteIds),
  );
  const members = await membersOf([...new Set(rows.map((row) => row.trip_id))]);

  const votes = new Map(
    rows.map((row): [string, Vote] => {
      const answers = new Map(row.answers.map(({ user_id: id, answer }) => [id, answer]));
      return [
        row.id,
        {
          id: row.id,
          tripId: row.trip_id,
          change: toChange(row.kind, row.trip_item_id),
          place: toPlaceOr18Plus(row.place),
          clipId: row.clip_id,
          proposedBy: row.is_from_strae ? 'strae' : toPersonOrNull(row.proposer),
          ballots: (members.get(row.trip_id) ?? []).map((person) => ({
            person,
            answer: answers.get(person.id) ?? null,
          })),
          closesAt: row.closes_at,
          result: row.status === 'open' ? null : toResult(row.result, row.result_day, row.result_starts_at),
        },
      ];
    }),
  );
  return voteIds.flatMap((id) => votes.get(id) ?? []);
}

/** By trip, in the order they joined. */
async function membersOf(tripIds: string[]): Promise<Map<string, Person[]>> {
  const rows = await ask(
    supabase
      .from('trip_members')
      .select(`trip_id, person:people!trip_members_user_id_fkey(${PERSON})`)
      .in('trip_id', tripIds)
      .order('joined_at')
      .order('user_id'),
  );
  const members = new Map<string, Person[]>();
  for (const { trip_id: tripId, person } of rows) {
    members.set(tripId, [...(members.get(tripId) ?? []), toPerson(person)]);
  }
  return members;
}

function toChange(kind: 'add' | 'remove' | 'swap', stopId: string | null): Vote['change'] {
  if (kind === 'add') return { kind };
  // The stop may be gone by now. Its ID is still what the vote was about.
  if (kind === 'remove') return { kind, stopId: stopId ?? '' };
  // Nothing can open one until the planner exists.
  throw new DataError('failed', 'Swaps wait for the planner (C8)');
}

function toResult(
  result: 'placed' | 'kept-as-idea' | 'no-room' | 'removed' | 'left-as-is' | null,
  day: string | null,
  startsAt: string | null,
): VoteResult {
  if (result === 'placed' && day !== null && startsAt !== null) {
    return { kind: 'placed', day, startsAt: startsAt.slice(0, 5) };
  }
  // The planner will say which stop it could replace (C8).
  if (result === 'no-room') return { kind: 'no-room', couldReplace: null };
  if (result === 'kept-as-idea' || result === 'removed') return { kind: result };
  return { kind: 'left-as-is' };
}
