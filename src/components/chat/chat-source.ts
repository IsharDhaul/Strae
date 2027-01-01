// Where a trip's chat reads and sends: our own data functions, or the sample chats.

import { sampleChatSource } from '@/components/chat/sample-chat';
import { isSample } from '@/components/trip/sample-trips';
import { castVote, getChat, sendMessage, voteOnSuggestion, watchChat } from '@/lib/data/chat';
import { search } from '@/lib/data/search';
import { addPlaces, getTripLikes, getWantToGo } from '@/lib/data/trips';
import type { Place, TripLikes } from '@/lib/shapes';

/** A place from clips the group liked. Under 18, a bar or club is only a name, and null is 18+ (11.12). */
export type LikedPlace = TripLikes['places'][number];

export type ChatSource = {
  getChat: typeof getChat;
  watchChat: typeof watchChat;
  sendMessage: typeof sendMessage;
  castVote: typeof castVote;
  voteOnSuggestion: typeof voteOnSuggestion;
  addPlaces: typeof addPlaces;
  getLikedPlaces: (tripId: string) => Promise<LikedPlace[]>;
  getWantToGo: typeof getWantToGo;
  /** The trip only matters to the sample: a real account never finds what it may not see. */
  searchPlaces: (text: string, cityId: number, tripId: string) => Promise<Place[]>;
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
