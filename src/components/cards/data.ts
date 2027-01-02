// What the story cards show, and where it comes from. A screen never asks the database itself. It
// asks a `CardsSource`, which is the real one below or, in a development build, made-up data.
//
// Some of what the cards can print has nowhere to come from yet: the planning counts, the best day,
// scores for single places and a short join code. The real source leaves those empty, and a card
// leaves off what it doesn't know.

import type { ImageSource } from 'expo-image';
import { getPermissionsAsync } from 'expo-media-library';
import { Platform } from 'react-native';

import { findPhotos } from '@/components/home/trip-photos';
import { readChosenPhoto } from '@/components/trips/chosen-photo';
import { getAccount } from '@/lib/data/account';
import { getCardTrips, saveCard } from '@/lib/data/cards';
import { getGlobe, getMainCity } from '@/lib/data/globe';
import { getTrip, getWantToGo } from '@/lib/data/trips';
import { getHomes, getStartedFrom } from '@/lib/home';
import { homesAt, isNearAny, mainCityOf, startOf } from '@/lib/homes';
import {
  DataError,
  type Account,
  type CardNumber,
  type CardTrips,
  type City,
  type CityOrPlace,
  type Day,
  type Globe,
  type Month,
  type PastTrip,
} from '@/lib/shapes';

import { PHOTOS_ON_SHEET, type Design } from './designs';
import type { RouteCity } from './route';

/**
 * A web address, a photo on this iPhone, or a picture built into the app for the samples. A built-in
 * picture is a number on an iPhone and a small object in a browser.
 */
export type Picture = string | number | ImageSource;

export type CardsData = {
  account: Pick<Account, 'id' | 'name' | 'isUnder18'>;
  /** Finished trips, newest first */
  trips: PastTrip[];
  /** Trips still ahead: each can make an invite tag now, and the trip cards from `availableOn` */
  ahead: CardTrips['upcoming'];
  globe: Pick<Globe, 'counts' | 'lights' | 'rings' | 'routes'>;
  /** From Want to go, for the place card */
  wanted: CityOrPlace[];
};

/** A place on a finished trip with the person's own score. */
export type RankedPlace = { name: string; city: string; score: number; picture: Picture | null };

/** Counts from a trip planned in Strae. */
export type PlanCounts = { clipsLiked: number; madeThePlan: number; went: number; votes: number; passed: number };

/** Everything the five trip cards draw from. */
export type TripFacts = {
  trip: PastTrip;
  /**
   * Where they lived then, read from this phone. A card only draws it when the person has switched
   * "Show my starting city" on, and it is never saved or sent (PRD rule 20).
   */
  start: RouteCity | null;
  /** Exact days, from their own photos. Without them a card prints the month */
  dates: { from: Day; to: Day } | null;
  /** How many others were on the trip. Only ever a count: no friend is named on a card */
  friends: number | null;
  decidedBy: 'group-vote' | 'you';
  photoCount: number | null;
  /** Up to six of their own photos, in the order taken, for the contact sheet */
  photos: Picture[];
  /** Which of `photos` gets the red circle */
  favourite: number | null;
  /** Behind the pass and the receipt, and the title card's wide photo */
  cover: Picture | null;
  bestDay: Day | null;
  plan: PlanCounts | null;
  /** Best first */
  places: RankedPlace[];
};

export type InviteFacts = {
  tripId: string;
  destination: City;
  /** Null for a trip with no dates yet */
  month: Month | null;
  going: number;
  /** Null until trips have a short code. The tag then leaves it off */
  joinCode: string | null;
  cover: Picture | null;
};

export type Made = { pastTripId: string | null; design: Design; shows: CardNumber[]; showsStartingCity: boolean };

export type CardsSource = {
  /** Made up, and only ever in a development build */
  isSample: boolean;
  load: () => Promise<CardsData>;
  tripFacts: (trip: PastTrip, accountId: string) => Promise<TripFacts>;
  inviteFacts: (tripId: string) => Promise<InviteFacts>;
  /** Keeps the record that shows under Cards on the profile. The picture itself stays on the phone */
  save: (made: Made) => Promise<void>;
};

export const realCards: CardsSource = {
  isSample: false,
  load: loadCards,
  tripFacts: loadTripFacts,
  inviteFacts: loadInviteFacts,
  save: async ({ pastTripId, design, shows, showsStartingCity }) =>
    void (await saveCard(pastTripId, design, shows, showsStartingCity)),
};

async function loadCards(): Promise<CardsData> {
  const account = await getAccount();
  if (!account) throw new DataError('signed-out');
  // The globe first: it turns a trip that has just ended into a past trip.
  const globe = await getGlobe();
  const [{ ready, upcoming }, wantToGo] = await Promise.all([getCardTrips(), getWantToGo()]);
  return {
    account,
    trips: ready,
    ahead: upcoming,
    globe,
    wanted: wantToGo.map(({ what }) => what).filter((what) => mayBeOnACard(what, account.isUnder18)),
  };
}

/** Under 18 the server already holds back bars and clubs. This is a second check, on the phone. */
export function mayBeOnACard(what: CityOrPlace, isUnder18: boolean): boolean {
  if (what.kind === 'city' || !isUnder18) return true;
  return what.place.kind !== 'nightlife' && !what.place.isNameOnly && what.place.minimumAge === undefined;
}

async function loadTripFacts(trip: PastTrip, accountId: string): Promise<TripFacts> {
  const [homes, mainCity, started, chosen, planned] = await Promise.all([
    orNothing(getHomes(accountId), 'Home could not be read'),
    orNothing(
      getMainCity().then((main) => main?.city ?? null),
      'The main city could not be read',
    ),
    orNothing(getStartedFrom(accountId), 'Where journeys started could not be read'),
    orNothing(readChosenPhoto(accountId, trip.id), 'The trip’s chosen photo could not be read'),
    // A trip planned in Strae may still be readable, which says how many went.
    trip.tripId ? orNothing(getTrip(trip.tripId), 'The trip’s group could not be read') : null,
  ]);
  const found = trip.month && (await maySeePhotos()) ? await orNothing(findPhotos(trip, homes), 'The trip’s photos could not be read') : null;
  const cities = trip.stops.flatMap(({ city }) => (found?.get(city.id) ? [found.get(city.id)!] : []));
  const uris = cities.flatMap((city) => city.uris);

  const first = trip.stops[0]?.city;
  // Nothing within 50 miles of a home they had then is a trip away, so there is no way there to show.
  const home = homes && mainCity && first && !isNearAny(homesAt(homes, trip.month), first)
    ? mainCityOf(homes, mainCity, startOf(homes, started ?? { trips: {}, days: {} }, trip.id, trip.month))
    : null;

  const sheet = spread(uris, PHOTOS_ON_SHEET);
  // The one they picked for the trip, or else the one Trips shows for it.
  const most = [...cities].sort((a, b) => b.uris.length - a.uris.length)[0];
  const picked = chosen ?? most?.uris[Math.floor(most.uris.length / 2)] ?? null;
  let favourite: number | null = null;
  if (picked !== null && sheet.length === PHOTOS_ON_SHEET) {
    favourite = sheet.indexOf(picked);
    if (favourite === -1) {
      favourite = 2;
      sheet[favourite] = picked;
    }
  }

  const members = planned?.members.length ?? null;
  return {
    trip,
    start: home && { name: home.name, latitude: home.latitude, longitude: home.longitude },
    dates: cities.length > 0 ? { from: cities.map((city) => city.from).sort()[0], to: cities.map((city) => city.to).sort().at(-1)! } : null,
    friends: members === null ? null : members - 1,
    decidedBy: members !== null && members > 1 ? 'group-vote' : 'you',
    photoCount: found ? uris.length : null,
    photos: sheet,
    favourite,
    cover: picked ?? first?.photo?.url ?? null,
    bestDay: null,
    plan: null,
    // Only cities have scores so far, so a trip's cities stand in for its places.
    places: trip.stops
      .flatMap(({ city, score }) => (score === null ? [] : [{ name: city.name, city: city.country, score, picture: city.photo?.url ?? null }]))
      .sort((a, b) => b.score - a.score),
  };
}

async function loadInviteFacts(tripId: string): Promise<InviteFacts> {
  const trip = await getTrip(tripId);
  return {
    tripId,
    destination: trip.destination,
    month: trip.startsOn?.slice(0, 7) ?? null,
    going: trip.members.length,
    joinCode: null,
    cover: trip.destination.photo?.url ?? null,
  };
}

/** `count` of them, evenly through the list, so a sheet covers the whole trip. */
export function spread<T>(all: readonly T[], count: number): T[] {
  if (all.length <= count) return [...all];
  return Array.from({ length: count }, (_, index) => all[Math.round((index * (all.length - 1)) / (count - 1))]);
}

async function maySeePhotos(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const { granted, accessPrivileges } = await getPermissionsAsync(false, ['photo']);
  return granted || accessPrivileges === 'limited';
}

/** What is kept on the phone never takes the whole card down with it. */
async function orNothing<T>(promise: Promise<T>, what: string): Promise<T | null> {
  try {
    return await promise;
  } catch (error) {
    console.warn(what, error);
    return null;
  }
}
