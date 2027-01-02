// Where Friends, Find friends and a friend's page get what they show. A screen never asks the
// database itself. It asks a `FriendsSource`: the real one below or, in a development build,
// made-up people.

import { findInContacts, type ContactsAnswer } from '@/components/friends/contacts';
import {
  answerFriendRequest,
  findPeople,
  getFriends,
  getMyFriendLink,
  getPerson,
  removeFriend,
  sendFriendRequest,
  setHiddenFromBoards,
} from '@/lib/data/friends';
import { getBoard } from '@/lib/data/rankings';
import type { Friends, Person, PersonPage } from '@/lib/shapes';

/** `place` is where a friend stands on the user's own friends board, by cities. Null when they are not on it. */
export type PersonAndPlace = PersonPage & { place: number | null };

export type FriendsSource = {
  /** Made up, and only ever in a development build */
  isSample: boolean;
  getFriends: () => Promise<Friends>;
  answerRequest: (fromId: string, accept: boolean) => Promise<void>;
  /** Asking someone who has already asked makes the two friends */
  sendRequest: (personId: string) => Promise<void>;
  /** Also takes back a request that was sent */
  removeFriend: (personId: string) => Promise<void>;
  findPeople: (text: string) => Promise<Person[]>;
  findInContacts: () => Promise<ContactsAnswer>;
  getMyLink: () => Promise<{ url: string }>;
  getPerson: (personId: string) => Promise<PersonAndPlace>;
  setHiddenFromBoards: (personId: string, isHidden: boolean) => Promise<void>;
};

export const realFriends: FriendsSource = {
  isSample: false,
  getFriends,
  answerRequest: async (fromId, accept) => void (await answerFriendRequest(fromId, accept)),
  sendRequest: sendFriendRequest,
  removeFriend,
  findPeople,
  findInContacts,
  getMyLink: getMyFriendLink,
  async getPerson(personId) {
    const page = await getPerson(personId);
    return { ...page, place: page.relation === 'friend' ? await placeOf(personId) : null };
  },
  setHiddenFromBoards,
};

/** Only the board's first page is read, so someone far down a very long one has no place shown. */
async function placeOf(personId: string): Promise<number | null> {
  try {
    const board = await getBoard('cities', 'friends');
    if (board.kind !== 'open') return null;
    return board.rows.items.find(({ person }) => person.id === personId)?.position ?? null;
  } catch (error) {
    // The page is worth showing without it.
    console.warn('Their place among friends could not be read', error);
    return null;
  }
}
