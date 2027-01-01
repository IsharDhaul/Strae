// Made-up friends, for trying every screen of Friends on a phone without sending anyone a request.
// Only a development build has them: open strae://friends?sample=full, or `empty`, `loading`,
// `failed` or `signed-out` in place of `full`. They start again each time the app does.

import type { FriendsSource, PersonAndPlace } from '@/components/friends/data';
import { findCity } from '@/lib/cities';
import { monthsAgo, respond } from '@/lib/sample/tools';
import { DataError, type City, type Friend, type FriendRequest, type Friends, type Person, type PersonPage, type Relation } from '@/lib/shapes';

export const sampleNames = ['full', 'empty', 'loading', 'failed', 'signed-out'] as const;
export type SampleName = (typeof sampleNames)[number];

export const asSampleName = (value: string | undefined): SampleName | null =>
  (__DEV__ && sampleNames.find((name) => name === value)) || null;

const person = (username: string, name: string): Person => ({ id: `sample-${username}`, name, username, photo: null });

const me = person('you', 'Sam Ortiz');
const tess = person('tess.ol', 'Tess Okafor-Lindqvist');
const jonah = person('jonah', 'Jonah Weiss');
const maya = person('maya.c', 'Maya Castellanos');
const priya = person('priya', 'Priya Raman');
const dev = person('dev.m', 'Dev Malhotra');
const leo = person('leo.b', 'Leo Baptiste');
const hana = person('hana', 'Hana Sato');
const noor = person('noor', 'Noor Haddad');
const anika = person('anika', 'Anika Rao');
const caleb = person('caleb.w', 'Caleb Whitfield');
const imani = person('imani', 'Imani Brooks');
const sofia = person('sofia.m', 'Sofia Marchetti');

const everyone = [tess, jonah, maya, priya, dev, leo, hana, noor, anika, caleb, imani, sofia];
/** How many cities the made-up account has, for its place among friends. */
const MY_CITIES = 14;

function city(latitude: number, longitude: number): City {
  const found = findCity(latitude, longitude);
  if (!found) throw new Error(`No city near ${latitude}, ${longitude}`);
  return { ...found, region: null, photo: null };
}

type Globe = NonNullable<PersonPage['globe']>;

/** Worked out once, on first use, because finding a city reads the whole list. */
let made: Record<string, { joinedIn: string; globe: Globe | null }> | null = null;

function pages() {
  if (made) return made;
  const [lisbon, porto, madrid, barcelona] = [city(38.7223, -9.1393), city(41.1579, -8.6291), city(40.4168, -3.7038), city(41.3851, 2.1734)];
  const [rome, florence, tokyo, kyoto] = [city(41.9028, 12.4964), city(43.7696, 11.2558), city(35.6895, 139.6917), city(35.0116, 135.7681)];
  const [newYork, mexicoCity, tbilisi, hanoi] = [city(40.7128, -74.006), city(19.4326, -99.1332), city(41.7151, 44.8271), city(21.0278, 105.8342)];
  const [istanbul, seoul, capeTown] = [city(41.0082, 28.9784), city(37.5665, 126.978), city(-33.9249, 18.4241)];

  const both = (place: City, myScore: number | null, theirScore: number | null) => ({ city: place, myScore, theirScore });
  const tessCities = [lisbon, porto, madrid, barcelona, rome, florence, tokyo, kyoto, newYork, mexicoCity, tbilisi, hanoi, istanbul, seoul, capeTown];
  const jonahCities = [lisbon, rome, tokyo, newYork, istanbul, seoul];
  made = {
    [tess.id]: {
      joinedIn: monthsAgo(9),
      globe: {
        counts: { cities: tessCities.length, countries: new Set(tessCities.map(({ countryCode }) => countryCode)).size, daysAway: 118 },
        cities: tessCities,
        topCities: [
          { city: tbilisi, score: 9.7 },
          { city: hanoi, score: 8.9 },
          { city: lisbon, score: 8.7 },
          { city: kyoto, score: 8.2 },
        ],
        bothBeen: [
          both(lisbon, 9.1, 8.7),
          both(porto, 8.0, null),
          both(madrid, null, null),
          both(barcelona, 8.1, null),
          both(rome, 8.6, null),
          both(florence, null, null),
          both(tokyo, 8.5, null),
          both(kyoto, 9.6, 8.2),
          both(newYork, null, null),
          both(mexicoCity, 8.2, null),
        ],
      },
    },
    [jonah.id]: {
      joinedIn: monthsAgo(4),
      globe: {
        counts: { cities: jonahCities.length, countries: new Set(jonahCities.map(({ countryCode }) => countryCode)).size, daysAway: null },
        cities: jonahCities,
        topCities: [],
        bothBeen: [both(lisbon, 9.1, null), both(rome, 8.6, null), both(tokyo, 8.5, null), both(newYork, null, null)],
      },
    },
  };
  return made;
}

const firstFriends = (): Friend[] => [
  { person: tess, counts: { cities: 15, countries: 11 } },
  { person: jonah, counts: { cities: 6, countries: 6 } },
  { person: maya, counts: { cities: 12, countries: 7 } },
  { person: priya, counts: { cities: 9, countries: 4 } },
  { person: dev, counts: { cities: 8, countries: 5 } },
  { person: leo, counts: { cities: 8, countries: 3 } },
  { person: hana, counts: { cities: 5, countries: 2 } },
  // Keeps their globe private, so there are no counts to show.
  { person: noor, counts: null },
];
const firstRequests = (): FriendRequest[] => [{ from: anika, knows: [maya, tess] }];

// What the sample reads and changes, so a request sent on one screen shows on the next.
const state = {
  friends: firstFriends(),
  requests: firstRequests(),
  sent: [] as Person[],
  hidden: [] as string[],
};

function relationTo(personId: string): Relation {
  if (personId === me.id) return 'me';
  if (state.friends.some(({ person: each }) => each.id === personId)) return 'friend';
  if (state.sent.some((each) => each.id === personId)) return 'request-sent';
  return state.requests.some(({ from }) => from.id === personId) ? 'request-received' : 'none';
}

/** By cities, with the made-up account among them. People who hide their counts are not on the board. */
function placeOf(personId: string): number | null {
  const mine = state.friends.find(({ person: each }) => each.id === personId)?.counts;
  if (!mine || state.hidden.includes(personId)) return null;
  const ahead = state.friends.filter(({ counts }) => counts !== null && counts.cities > mine.cities).length;
  return 1 + ahead + Number(MY_CITIES > mine.cities);
}

const friendsNow = (): Friends => ({ requests: state.requests, sent: state.sent, friends: state.friends });

function befriend(who: Person) {
  state.requests = state.requests.filter(({ from }) => from.id !== who.id);
  state.sent = state.sent.filter((each) => each.id !== who.id);
  state.friends = [...state.friends, { person: who, counts: null }];
}

export function sampleFriends(name: SampleName): FriendsSource {
  const isEmpty = name === 'empty';
  const fail = async () => {
    // Long enough to see the loading shapes, which only show after 300 ms.
    if (name === 'loading') await new Promise((resolve) => setTimeout(resolve, 6000));
    await respond(undefined);
    if (name === 'failed') throw new DataError('offline');
    if (name === 'signed-out') throw new DataError('signed-out');
  };
  return {
    isSample: true,
    async getFriends() {
      await fail();
      return isEmpty ? { requests: [], sent: state.sent, friends: [] } : friendsNow();
    },
    async answerRequest(fromId, accept) {
      await respond(undefined);
      const asked = state.requests.find(({ from }) => from.id === fromId);
      if (!asked) return;
      if (accept) befriend(asked.from);
      else state.requests = state.requests.filter(({ from }) => from.id !== fromId);
    },
    async sendRequest(personId) {
      await respond(undefined);
      const who = everyone.find((each) => each.id === personId);
      const relation = relationTo(personId);
      if (!who) throw new DataError('not-found');
      if (relation === 'request-received') befriend(who);
      if (relation === 'none') state.sent = [who, ...state.sent];
    },
    async removeFriend(personId) {
      await respond(undefined);
      state.friends = state.friends.filter(({ person: each }) => each.id !== personId);
      state.sent = state.sent.filter((each) => each.id !== personId);
    },
    async findPeople(text) {
      await respond(undefined);
      const words = text.trim().toLowerCase().replace(/^@/, '');
      if (words.length < 2) return [];
      return everyone.filter(({ name: full, username }) => full.toLowerCase().includes(words) || username.includes(words));
    },
    // A sample never asks for contacts or reads them.
    findInContacts: () =>
      respond({ kind: 'checked', people: [imani, sofia].filter((each) => relationTo(each.id) !== 'friend'), isPartial: false }),
    getMyLink: () => respond({ url: `strae://person/${me.id}` }),
    async getPerson(personId): Promise<PersonAndPlace> {
      await fail();
      const who = everyone.find((each) => each.id === personId);
      if (!who) throw new DataError('not-found');
      const relation = relationTo(personId);
      const page = pages()[personId];
      return {
        person: who,
        relation,
        joinedIn: page?.joinedIn ?? monthsAgo(2),
        isHiddenFromMyBoards: state.hidden.includes(personId),
        // Only a friend's globe is ever sent, and only when they share it.
        globe: relation === 'friend' ? (page?.globe ?? null) : null,
        place: relation === 'friend' ? placeOf(personId) : null,
      };
    },
    async setHiddenFromBoards(personId, isHidden) {
      await respond(undefined);
      state.hidden = isHidden ? [...state.hidden, personId] : state.hidden.filter((each) => each !== personId);
    },
  };
}
