// Story cards already made, and the trips one can be made for. Sample data until B3 makes it
// real. The image itself is made and kept on the phone.

import type { CardNumber, CardStyle, CardTrips, StoryCard } from '../shapes';
import { state } from '../sample/state';
import { found, newId, respond } from '../sample/tools';

export async function getCardTrips(): Promise<CardTrips> {
  return respond({
    ready: state.pastTrips,
    upcoming: state.trips.flatMap((trip) =>
      trip.endsOn === null || trip.phase === 'ended' ? [] : [{ tripId: trip.id, name: trip.name, availableOn: trip.endsOn }],
    ),
  });
}

/** Newest first. */
export async function getCards(): Promise<StoryCard[]> {
  return respond(state.cards);
}

export async function saveCard(pastTripId: string, style: CardStyle, shows: CardNumber[]): Promise<StoryCard> {
  const trip = found(state.pastTrips.find((pastTrip) => pastTrip.id === pastTripId));
  const card: StoryCard = {
    id: newId('card'),
    pastTripId,
    tripName: trip.name,
    style,
    shows,
    madeAt: new Date().toISOString(),
  };
  state.cards = [card, ...state.cards];
  return respond(card);
}

export async function removeCard(cardId: string): Promise<void> {
  state.cards = state.cards.filter((card) => card.id !== cardId);
  return respond(undefined);
}
