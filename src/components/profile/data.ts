// What Profile shows, and where it comes from: the person's own account, globe, past trips, place
// among friends, uploads and story cards. A screen never asks the database itself. It asks a
// `ProfileSource`, which is the real one below or, in a development build, made-up data.

import { routesOf, type Starts } from '@/components/home/journeys';
import type { City as ListedCity } from '@/lib/cities';
import { getAccount, isUsernameFree, setProfilePhoto, updateAccount } from '@/lib/data/account';
import { getCards } from '@/lib/data/cards';
import { getFriends } from '@/lib/data/friends';
import { getGlobe, getMainCity, getPastTrips, removePastTrip, replacePastTrip } from '@/lib/data/globe';
import { getBoard } from '@/lib/data/rankings';
import { deleteUpload, getUploads } from '@/lib/data/uploads';
import { getHomes, getStartedFrom, setHome } from '@/lib/home';
import type { Homes } from '@/lib/homes';
import { DataError, type Account, type Globe, type NewPastTrip, type PastTrip, type StoryCard, type Upload } from '@/lib/shapes';

export type ProfileData = {
  account: Account;
  /** With the routes drawn from where they lived then, which only this phone knows (PRD rule 20) */
  globe: Globe;
  /** Read from this phone. Null until they have set a home, or when it could not be read */
  homes: Homes | null;
  /** Newest first */
  trips: PastTrip[];
  /** Among friends, by cities. Null with no friends to stand among */
  standing: { position: number; outOf: number } | null;
  friendCount: number;
  /** Requests waiting for an answer */
  requestCount: number;
};

export type ProfileSource = {
  /** Made up, and only ever in a development build */
  isSample: boolean;
  load: () => Promise<ProfileData>;
  getUploads: () => Promise<Upload[]>;
  deleteUpload: (uploadId: string) => Promise<void>;
  getCards: () => Promise<StoryCard[]>;
  isUsernameFree: (username: string) => Promise<boolean>;
  saveNames: (changes: { name?: string; username?: string }) => Promise<Account>;
  /** A JPEG or PNG on this phone, from the system picker */
  savePhoto: (uri: string) => Promise<Account>;
  /** On this phone only */
  saveHome: (accountId: string, city: ListedCity) => Promise<void>;
  replaceTrip: (pastTripId: string, trip: NewPastTrip) => Promise<void>;
  removeTrip: (pastTripId: string) => Promise<void>;
};

export const realProfile: ProfileSource = {
  isSample: false,
  load: loadProfile,
  getUploads,
  deleteUpload,
  getCards,
  isUsernameFree,
  saveNames: (changes) => updateAccount(changes),
  savePhoto: setProfilePhoto,
  saveHome: (accountId, city) => setHome(accountId, city.id),
  replaceTrip: async (pastTripId, trip) => void (await replacePastTrip(pastTripId, trip)),
  removeTrip: removePastTrip,
};

async function loadProfile(): Promise<ProfileData> {
  const account = await getAccount();
  if (!account) throw new DataError('signed-out');
  // The globe first: it turns a trip that has just ended into a past trip.
  const globe = await getGlobe();
  const [trips, board, friends, homes, mainCity, started] = await Promise.all([
    getPastTrips(),
    getBoard('cities', 'friends'),
    getFriends(),
    orNothing(getHomes(account.id), 'Home could not be read'),
    orNothing(
      getMainCity().then((main) => main?.city ?? null),
      'The main city could not be read',
    ),
    orNothing(getStartedFrom(account.id), 'Where journeys started could not be read'),
  ]);
  const starts: Starts | null = homes && mainCity && { homes, mainCity, started: started ?? { trips: {}, days: {} } };
  const mine = board.kind === 'open' ? board.me : null;
  return {
    account,
    globe: { ...globe, routes: routesOf(trips, starts) },
    homes,
    trips,
    standing:
      board.kind === 'open' && mine && board.peopleCount > 1
        ? { position: mine.position, outOf: board.peopleCount }
        : null,
    friendCount: friends.friends.length,
    requestCount: friends.requests.length,
  };
}

/** What is kept on the phone never takes the whole screen down with it. */
async function orNothing<T>(promise: Promise<T>, what: string): Promise<T | null> {
  try {
    return await promise;
  } catch (error) {
    console.warn(what, error);
    return null;
  }
}
