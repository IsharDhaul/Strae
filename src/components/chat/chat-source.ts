// Where a trip's chat reads and sends: our own data functions, or the sample chats.

import { sampleChatSource } from '@/components/chat/sample-chat';
import { isSample } from '@/components/trip/sample-trips';
import { castVote, getChat, sendMessage, voteOnSuggestion, watchChat } from '@/lib/data/chat';
import { search } from '@/lib/data/search';
import { addPlaces, getTripLikes, getWantToGo } from '@/lib/data/trips';
import type { ClipCredit, Person, Place, PlaceOr18Plus } from '@/lib/shapes';

/**
 * A place from clips the group liked. Null is one that is 18+, for someone under 18 (11.12). Only the
 * sample has those: `getTripLikes` leaves them out.
 */
export type LikedPlace = { place: PlaceOr18Plus; likedBy: Person[]; clips: ClipCredit[] };

export type ChatSource = {
  getChat: typeof getChat;
  watchChat: typeof watchChat;
  sendMessage: typeof sendMessage;
  castVote: typeof castVote;
  voteOnSuggestion: typeof voteOnSuggestion;
  addPlaces: typeof addPlaces;
  getLikedPlaces: (tripId: string) => Promise<LikedPlace[]>;
  getWantToGo: typeof getWantToGo;
  searchPlaces: (text: string, cityId: number) => Promise<Place[]>;
};

const realSource: ChatSource = {
  getChat,
  watchChat,
  sendMessage,
  castVote,
  voteOnSuggestion,
  addPlaces,
  getLikedPlaces: async (tripId) => (await getTripLikes(tripId)).places,
  getWantToGo,
  searchPlaces: async (text, cityId) =>
    (await search(text, cityId)).places.flatMap(({ what }) => (what.kind === 'place' ? [what.place] : [])),
};

export const chatSourceFor = (tripId: string): ChatSource => (isSample(tripId) ? sampleChatSource : realSource);
