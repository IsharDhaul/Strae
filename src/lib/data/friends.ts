// Friends, following, blocking, and other people's pages. Sample data until B4 makes it real.
// Nothing here lists strangers (PRD rule 23): finding someone by name is in search.ts.

import type { Creator, Friends, Person, PersonPage, Relation } from '../shapes';
import { me, sampleCreator, samplePeople } from '../sample/people';
import { hanoi, kyoto, lisbon, oaxaca } from '../sample/places';
import { state } from '../sample/state';
import { found, respond } from '../sample/tools';

export async function getFriends(): Promise<Friends> {
  return respond(state.friends);
}

export async function sendFriendRequest(personId: string): Promise<void> {
  const person = found(samplePeople.find((other) => other.id === personId));
  if (relationTo(personId) === 'none') {
    state.friends = { ...state.friends, sent: [...state.friends.sent, person] };
  }
  return respond(undefined);
}

export async function answerFriendRequest(requestId: string, accept: boolean): Promise<Friends> {
  const request = found(state.friends.requests.find((waiting) => waiting.id === requestId));
  state.friends = {
    ...state.friends,
    requests: state.friends.requests.filter((waiting) => waiting.id !== requestId),
    friends: accept ? [...state.friends.friends, request.from] : state.friends.friends,
  };
  return respond(state.friends);
}

/** Also takes back a request that was sent. */
export async function removeFriend(personId: string): Promise<void> {
  forget(personId);
  return respond(undefined);
}

/** Phone numbers are hashed on the phone first, and none are kept. */
export async function findFriendsFromContacts(hashedPhones: string[]): Promise<Person[]> {
  return respond(samplePeople.filter((person) => relationTo(person.id) === 'none'));
}

export async function getMyFriendLink(): Promise<{ url: string }> {
  return respond({ url: 'https://example.com/sample-friend-link' });
}

export async function getPerson(personId: string): Promise<PersonPage> {
  const person = found([me, ...samplePeople].find((other) => other.id === personId));
  const relation = relationTo(personId);
  const canSee = relation === 'friend' || relation === 'me';
  return respond({
    person,
    relation,
    globe: canSee
      ? {
          counts: { cities: 4, countries: 4, daysAway: 31, miles: 5240 },
          cities: [kyoto, lisbon, hanoi, oaxaca],
          bothBeen: [kyoto, lisbon, hanoi],
        }
      : null,
  });
}

export async function getCreator(personId: string): Promise<Creator> {
  if (personId !== sampleCreator.person.id) {
    const person = found(samplePeople.find((other) => other.id === personId));
    return respond({ ...sampleCreator, person, hasCreatorBadge: false, livesIn: null, clipCount: 1, isFollowed: false });
  }
  return respond(state.creator);
}

export async function setFollowing(personId: string, isFollowed: boolean): Promise<void> {
  if (personId === state.creator.person.id) state.creator = { ...state.creator, isFollowed };
  state.clips = state.clips.map((clip) =>
    clip.author.kind === 'person' && clip.author.person.id === personId
      ? { ...clip, author: { ...clip.author, isFollowed } }
      : clip,
  );
  return respond(undefined);
}

export async function getBlocked(): Promise<Person[]> {
  return respond(state.blocked);
}

/** Also ends the friendship. */
export async function setBlocked(personId: string, isBlocked: boolean): Promise<void> {
  const others = state.blocked.filter((person) => person.id !== personId);
  if (isBlocked) {
    forget(personId);
    state.blocked = [...others, found(samplePeople.find((person) => person.id === personId))];
  } else {
    state.blocked = others;
  }
  return respond(undefined);
}

function relationTo(personId: string): Relation {
  if (personId === me.id) return 'me';
  if (state.friends.friends.some((person) => person.id === personId)) return 'friend';
  if (state.friends.sent.some((person) => person.id === personId)) return 'request-sent';
  if (state.friends.requests.some((request) => request.from.id === personId)) return 'request-received';
  return 'none';
}

function forget(personId: string) {
  state.friends = {
    requests: state.friends.requests.filter((request) => request.from.id !== personId),
    sent: state.friends.sent.filter((person) => person.id !== personId),
    friends: state.friends.friends.filter((person) => person.id !== personId),
  };
}
