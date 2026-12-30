// What Home shows, gathered in one go: the person's own globe, miles, next trip and the lists
// under them. The main city and home are read from the phone and never sent anywhere (PRD rule 20).

import { milesBetween } from '@/lib/cities';
import { getAccount } from '@/lib/data/account';
import { getGlobe, getHomeScroll, getMainCity, getMiles, getPastTrips } from '@/lib/data/globe';
import { getNotifications } from '@/lib/data/notifications';
import { getInvite, getTrips } from '@/lib/data/trips';
import { getHome, MILES_AROUND_HOME } from '@/lib/home';
import { forgetInvite, keptInvite } from '@/lib/pending-invite';
import {
  DataError,
  type Account,
  type City,
  type Day,
  type Globe,
  type HomeScroll,
  type InvitePreview,
  type Miles,
  type PastTrip,
  type TransportMode,
  type TripSummary,
} from '@/lib/shapes';

export type HomeAccount = Pick<Account, 'id' | 'joinedOn' | 'isUnder18' | 'visibility'>;

export type MileRow = {
  from: string;
  to: string;
  miles: number;
  mode: TransportMode | null;
  loggedOn: Day;
};

export type HomeData = {
  account: HomeAccount;
  globe: Globe;
  /** Newest first */
  trips: PastTrip[];
  scroll: HomeScroll;
  /** Newest first. The first and last legs are worked out here, on the phone */
  mileRows: MileRow[];
  miles: number;
  home: City | null;
  mainCity: City | null;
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
  const [trips, scroll, miles, ahead, home, mainCity, hasUnread] = await Promise.all([
    getPastTrips(),
    getHomeScroll(),
    getMiles(),
    getTrips(),
    orNothing(
      getHome(account.id).then((city) => city && { ...city, region: null, photo: null }),
      'Home could not be read',
    ),
    orNothing(
      getMainCity().then((main) => main?.city ?? null),
      'The main city could not be read',
    ),
    // Only the dot on the bell, so it never takes Home down with it.
    orNothing(
      getNotifications().then((page) => page.items.some((item) => !item.isRead)),
      'Notifications could not be read',
    ),
  ]);
  const mileRows = allMileRows(miles, mainCity, home);
  return {
    account,
    globe,
    trips,
    scroll,
    mileRows,
    miles: mileRows.reduce((sum, row) => sum + row.miles, 0),
    home,
    mainCity,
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

/** The city-to-city legs, plus the way from the main city to a trip and back. */
export function allMileRows({ legs, mainCityLegs }: Miles, mainCity: City | null, home: City | null): MileRow[] {
  const rows: (MileRow & { order: number })[] = legs.map(({ from, to, miles, mode, loggedOn }) => ({
    from: from.name,
    to: to.name,
    miles,
    mode,
    loggedOn,
    order: 1,
  }));
  if (mainCity) {
    for (const { direction, city, mode, loggedOn } of mainCityLegs) {
      // Nothing this close to home is counted or shown.
      if (home && milesBetween(home, city) <= MILES_AROUND_HOME) continue;
      const miles = Math.round(milesBetween(mainCity, city));
      if (miles === 0) continue;
      const out = direction === 'out';
      const [from, to] = out ? [mainCity, city] : [city, mainCity];
      rows.push({ from: from.name, to: to.name, miles, mode, loggedOn, order: out ? 0 : 2 });
    }
  }
  return rows
    .sort((a, b) => b.loggedOn.localeCompare(a.loggedOn) || a.order - b.order)
    .map(({ order, ...row }) => row);
}

/**
 * What the globe draws. The plane flies the oldest trip first, and each one starts and ends in the
 * main city when the phone knows it, so a trip to one city still has a way there.
 */
export function globeDataOf({ globe, trips, mainCity }: HomeData): Globe {
  const routes = [...trips].reverse().flatMap(({ id, name, stops }) => {
    const cities = stops.map((stop) => stop.city);
    // How they got to each city after the first, which decides what the plane flies.
    const modes = stops.slice(1).map((stop) => stop.mode);
    if (mainCity && cities.length > 0) {
      if (cities[0].id !== mainCity.id) {
        cities.unshift(mainCity);
        modes.unshift(stops[0].mode);
      }
      if (cities[cities.length - 1].id !== mainCity.id) {
        cities.push(mainCity);
        // Nobody is asked how they got home.
        modes.push(null);
      }
    }
    return cities.length > 1 ? [{ pastTripId: id, name, cities, modes }] : [];
  });
  return { ...globe, routes };
}
