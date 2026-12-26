// Friends, following, blocking, and other people's pages. Sample data until B4 makes it real.
// Nothing here lists strangers (PRD rule 23): finding someone by name is in search.ts.

import type { Creator, Friends, Person, PersonPage, Relation } from '../shapes';
import { me, sampleCreator, samplePeople } from '../sample/people';
import { hanoi, kyoto, lisbon, oaxaca } from '../sample/places';
import { state } from '../sample/state';
import { found, monthsAgo, respond } from '../sample/tools';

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
    friends: accept ? [...state.friends.friends, { person: request.from, counts: { cities: 5, countries: 4 } }] : state.friends.friends,
  };
  return respond(state.friends);
}

/** Also takes back a request that was sent. */
export async function removeFriend(personId: string): Promise<void> {
  forget(personId);
  return respond(undefined);
}

/** Leaves out anyone who has turned `findableByPhone` off, if we agree that. Phone numbers are hashed on the phone first, and none are kept. */
export async function findFriendsFromContacts(hashedPhones: string[]): Promise<Person[]> {
  return respond(samplePeople.filter((person) => relationTo(person.id) === 'none'));
}

export async function getMyFriendLink(): Promise<{ url: string }> {
  return respond({ url: 'https://example.com/sample-friend-link' });
}

export async function getPerson(personId: string): Promise<PersonPage> {
  const person = found([me, ...samplePeople].find((other) => other.id === personId));
  const relation = relationTo(personId);
  const friend = state.friends.friends.find((other) => other.person.id === personId);
  const canSee = relation === 'me' || Boolean(friend?.counts);
  return respond({
    person,
    relation,
    joinedIn: monthsAgo(1),
    isHiddenFromMyBoards: state.hiddenFromBoards.includes(personId),
    globe: canSee
      ? {
          counts: { cities: 4, countries: 4, daysAway: 31, miles: 5240 },
          cities: [kyoto, lisbon, hanoi, oaxaca],
          topCities: [
            { city: oaxaca, score: 9.2 },
            { city: kyoto, score: 8.2 },
          ],
          bothBeen: [
            { city: kyoto, myScore: 9.4, theirScore: 8.2 },
            { city: lisbon, myScore: 8.1, theirScore: null },
            { city: hanoi, myScore: null, theirScore: null },
          ],
        }
      : null,
  });
}

export async function getCreator(personId: string): Promise<Creator> {
  if (personId !== sampleCreator.person.id) {
    const person = found(samplePeople.find((other) => other.id === personId));
    return respond({ ...sampleCreator, person, hasCreatorBadge: false, bio: null, livesIn: null, clipCount: 1, placeCount: 1, followerCount: 0, isFollowed: false });
  }
  return respond(state.creator);
}

export async function getCreatorLink(personId: string): Promise<{ url: string }> {
  return respond({ url: `https://example.com/sample-creator/${personId}` });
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

/** "Hide from boards", for one friend. It changes only your own boards, and they are not told. */
export async function setHiddenFromBoards(personId: string, isHidden: boolean): Promise<void> {
  const others = state.hiddenFromBoards.filter((id) => id !== personId);
  state.hiddenFromBoards = isHidden ? [...others, personId] : others;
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
  if (state.friends.friends.some((friend) => friend.person.id === personId)) return 'friend';
  if (state.friends.sent.some((person) => person.id === personId)) return 'request-sent';
  if (state.friends.requests.some((request) => request.from.id === personId)) return 'request-received';
  return 'none';
}

function forget(personId: string) {
  state.friends = {
    requests: state.friends.requests.filter((request) => request.from.id !== personId),
    sent: state.friends.sent.filter((person) => person.id !== personId),
    friends: state.friends.friends.filter((friend) => friend.person.id !== personId),
  };
}
