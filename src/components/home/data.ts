// What Home shows, gathered in one go: the person's own globe, miles, next trip and the lists
// under them. The main city and home are read from the phone and never sent anywhere (PRD rule 20).

import { getAccount } from '@/lib/data/account';
import { getGlobe, getHomeScroll, getMainCity, getMiles, getPastTrips } from '@/lib/data/globe';
import { getNotifications } from '@/lib/data/notifications';
import { getInvite, getTrips } from '@/lib/data/trips';
import { getHomes, getStartedFrom } from '@/lib/home';
import { forgetInvite, keptInvite } from '@/lib/pending-invite';
import {
  DataError,
  type Account,
  type Globe,
  type HomeScroll,
  type InvitePreview,
  type PastTrip,
  type TripSummary,
} from '@/lib/shapes';

import { allMileRows, routesOf, type MileRow, type Starts } from './journeys';

export type HomeAccount = Pick<Account, 'id' | 'joinedOn' | 'isUnder18' | 'visibility'>;

export type HomeData = {
  account: HomeAccount;
  globe: Globe;
  /** Newest first */
  trips: PastTrip[];
  scroll: HomeScroll;
  /** Newest first. The first and last legs are worked out here, on the phone */
  mileRows: MileRow[];
  miles: number;
  /** Null until they have set a home */
  starts: Starts | null;
  next: TripSummary | null;
  /** The invite that brought a new person in */
  invite: { token: string; preview: InvitePreview } | null;
  hasUnread: boolean;
};

export async function loadHome(): Promise<HomeData> {
  const account = await getAccount();
  if (!account) throw new DataError('signed-out');
  // The globe first: it turns a trip that has just ended into a past trip.
  const globe = await getGlobe();
  const [trips, scroll, miles, ahead, homes, mainCity, started, hasUnread] = await Promise.all([
    getPastTrips(),
    getHomeScroll(),
    getMiles(),
    getTrips(),
    orNothing(getHomes(account.id), 'Home could not be read'),
    orNothing(
      getMainCity().then((main) => main?.city ?? null),
      'The main city could not be read',
    ),
    orNothing(getStartedFrom(account.id), 'Where journeys started could not be read'),
    // Only the dot on the bell, so it never takes Home down with it.
    orNothing(
      getNotifications().then((page) => page.items.some((item) => !item.isRead)),
      'Notifications could not be read',
    ),
  ]);
  const starts = homes && mainCity && { homes, mainCity, started: started ?? { trips: {}, days: {} } };
  const mileRows = allMileRows(miles, starts);
  return {
    account,
    globe,
    trips,
    scroll,
    mileRows,
    miles: mileRows.reduce((sum, row) => sum + row.miles, 0),
    starts,
    next: ahead[0] ?? null,
    invite: await pendingInvite(),
    hasUnread: hasUnread ?? false,
  };
}

/** The invite still waiting, if its link works. A dead link is forgotten. */
async function pendingInvite(): Promise<HomeData['invite']> {
  try {
    const token = await keptInvite();
    if (token === null) return null;
    try {
      return { token, preview: await getInvite(token) };
    } catch (error) {
      if (error instanceof DataError && (error.reason === 'expired' || error.reason === 'not-found')) {
        await forgetInvite();
        return null;
      }
      throw error;
    }
  } catch (error) {
    console.warn('The invite could not be read', error);
    return null;
  }
}

async function orNothing<T>(promise: Promise<T>, what: string): Promise<T | null> {
  try {
    return await promise;
  } catch (error) {
    console.warn(what, error);
    return null;
  }
}

/** What the globe draws. */
export function globeDataOf({ globe, trips, starts }: HomeData): Globe {
  return { ...globe, routes: routesOf(trips, starts) };
}
