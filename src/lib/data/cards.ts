// Story cards already made, and the trips one can be made for. The image itself is made and kept
// on the phone.

import type { Database } from '../database-types';
import { stillAheadFrom } from '../dates';
import { ask, myId } from '../request';
import type { CardNumber, CardStyle, CardTrips, StoryCard } from '../shapes';
import { supabase } from '../supabase';
import { getPastTrips } from './globe';

const CARD = 'id, past_trip_id, style, shows, shows_starting_city, made_at, trip:past_trips(name)';

export async function getCardTrips(): Promise<CardTrips> {
  const [ready, upcoming] = await Promise.all([
    getPastTrips(),
    ask(supabase.from('trips').select('id, name, ends_on').gte('ends_on', stillAheadFrom()).order('ends_on')),
  ]);
  return {
    ready,
    upcoming: upcoming.flatMap(({ id, name, ends_on: endsOn }) =>
      endsOn === null ? [] : [{ tripId: id, name, availableOn: endsOn }],
    ),
  };
}

/** Newest first. */
export async function getCards(): Promise<StoryCard[]> {
  const rows = await ask(supabase.from('story_cards').select(CARD).order('made_at', { ascending: false }));
  return rows.map(toCard);
}

/**
 * Records that the starting city was shown, never which city it was. `pastTripId` is null for a card
 * that is not about a finished trip.
 */
export async function saveCard(
  pastTripId: string | null,
  style: CardStyle,
  shows: CardNumber[],
  showsStartingCity: boolean,
): Promise<StoryCard> {
  const card = { user_id: await myId(), past_trip_id: pastTripId, style, shows, shows_starting_city: showsStartingCity };
  // The generated types still have the table as it was before 20270102010000_more_story_cards.sql,
  // and regenerating them needs Docker. Take this out once `npm run db:types` has been run.
  const known = card as typeof card & { past_trip_id: string; style: KnownStyle; shows: KnownNumber[] };
  return toCard(await ask(supabase.from('story_cards').insert(known).select(CARD).single()));
}

export async function removeCard(cardId: string): Promise<void> {
  await ask(supabase.from('story_cards').delete().eq('id', cardId));
}

type KnownStyle = Database['public']['Enums']['card_style'];
type KnownNumber = Database['public']['Enums']['card_number'];

type CardRow = {
  id: string;
  past_trip_id: string | null;
  style: CardStyle;
  shows: CardNumber[];
  shows_starting_city: boolean;
  made_at: string;
  trip: { name: string } | null;
};

function toCard(row: CardRow): StoryCard {
  return {
    id: row.id,
    pastTripId: row.past_trip_id,
    tripName: row.trip?.name ?? null,
    style: row.style,
    shows: row.shows,
    showsStartingCity: row.shows_starting_city,
    madeAt: row.made_at,
  };
}
