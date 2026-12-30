// The globe, past trips, miles and the scroll under Home.
// The next trip comes from trips.ts. Photos and exact dates never pass through here (PRD rule 16).

import { appOpenLegs } from '../app-open-miles';
import { cityById } from '../cities';
import { localDay, today } from '../dates';
import { arrivedHome, getHome, getSavedMainCity, hasBeenHome, homeNear, leftHome, saveMainCity } from '../home';
import { ask, myId } from '../request';
import { CITY, toBoardRow, toCity, toPerson } from '../rows';
import {
  DataError,
  type City,
  type Globe,
  type HomeScroll,
  type MainCity,
  type MainCityLeg,
  type Miles,
  type MilesLeg,
  type NewPastTrip,
  type PastTrip,
} from '../shapes';
import { supabase } from '../supabase';

export async function getGlobe(): Promise<Globe> {
  const id = await myId();
  // First, so a Strae trip that ended since the last time is on the globe.
  await ask(supabase.rpc('add_finished_trips'));
  const [counts, trips, others, wants, miles] = await Promise.all([
    ask(supabase.rpc('get_globe_counts', { person_id: id })),
    getPastTrips(),
    // Cities the app was opened in belong to no past trip.
    ask(supabase.from('visits').select(`city:cities(${CITY})`).is('past_trip_id', null)),
    ask(
      supabase
        .from('want_to')
        .select(`city:cities(${CITY}), place:places(city:cities(${CITY}))`)
        .order('created_at', { ascending: false }),
    ),
    getMiles(),
  ]);

  const lights = new Map<number, Globe['lights'][number]>();
  const light = (city: City, pastTripId: string | null) => {
    const known = lights.get(city.id) ?? { city, pastTripIds: [] };
    if (pastTripId !== null && !known.pastTripIds.includes(pastTripId)) known.pastTripIds.push(pastTripId);
    lights.set(city.id, known);
  };
  for (const trip of trips) trip.stops.forEach(({ city }) => light(city, trip.id));
  for (const { city } of others) light(toCity(city), null);

  const rings = new Map<number, City>();
  for (const want of wants) {
    // Both are missing for a nightlife place when the reader is under 18.
    const city = want.city ?? want.place?.city;
    if (city) rings.set(city.id, toCity(city));
  }

  return {
    counts: {
      cities: counts[0]?.cities ?? 0,
      countries: counts[0]?.countries ?? 0,
      daysAway: counts[0]?.days_away ?? null,
      miles: miles.total,
    },
    lights: [...lights.values()],
    rings: [...rings.values()],
    routes: trips
      .filter((trip) => trip.stops.length > 1)
      .map((trip) => ({
        pastTripId: trip.id,
        name: trip.name,
        cities: trip.stops.map((stop) => stop.city),
        modes: trip.stops.slice(1).map((stop) => stop.mode),
      })),
  };
}

export async function getHomeScroll(): Promise<HomeScroll> {
  const [nearest, trips, best, activity] = await Promise.all([
    nearestOnBoard(),
    getPastTrips(),
    ask(
      supabase.from('rankings').select(`score, city:cities(${CITY})`).eq('kind', 'city').order('position').limit(5),
    ),
    ask(supabase.rpc('get_friend_activity')),
  ]);
  const cities = await citiesById(activity.map((item) => item.city_id));

  const mine = nearest.find((row) => row.is_me);
  return {
    standing:
      !mine || mine.people_count < 2
        ? null
        : {
            position: mine.place,
            outOf: mine.people_count,
            nearest: nearest.map(toBoardRow),
          },
    bestCities: best.flatMap(({ score, city }) => (city ? [{ city: toCity(city), score }] : [])),
    years: yearsOf(trips),
    friendActivity: activity.flatMap((item) => {
      const city = cities.get(item.city_id);
      if (!city) return [];
      const person = toPerson({ ...item, id: item.user_id });
      return [{ id: item.id, person, did: item.did as 'finished-trip' | 'ranked-city', city }];
    }),
  };
}

/** Leaves out the miles to and from the user's main city, which only the phone can work out. See `Miles`. */
export async function getMiles(): Promise<Miles> {
  const [trips, opened, isHomeAgain] = await Promise.all([
    ask(
      supabase
        .from('past_trips')
        .select(
          `id, created_at, month, starts_on, ends_on, trip:trips(starts:cities!trips_starts_from_city_id_fkey(${CITY})), visits!inner(position, days, miles_from_previous, travel_mode, city:cities(${CITY}))`,
        )
        .eq('visits.before_joining', false)
        .order('created_at', { ascending: false })
        .order('position', { referencedTable: 'visits' }),
    ),
    ask(
      supabase
        .from('visits')
        .select(`miles_from_previous, created_at, city:cities(${CITY})`)
        .eq('source', 'app-open')
        .order('created_at'),
    ),
    hasBeenHome(await myId()),
  ]);
  const legs: MilesLeg[] = [];
  const mainCityLegs: MainCityLeg[] = [];
  for (const { id, month, created_at: createdAt, trip, visits } of trips) {
    const loggedOn = localDay(createdAt);
    let from = trip?.starts ? toCity(trip.starts) : null;
    // Measured from the city the trip names, or else from the main city and back to it. A first
    // city that already has miles was measured from a city on a trip the user can no longer open.
    if (!from && visits[0].miles_from_previous === null) {
      const [first, last] = [visits[0], visits[visits.length - 1]];
      mainCityLegs.push({ direction: 'out', city: toCity(first.city), mode: first.travel_mode, loggedOn, journey: id, month });
      mainCityLegs.push({ direction: 'back', city: toCity(last.city), mode: null, loggedOn, journey: id, month });
    }
    for (const visit of visits) {
      const to = toCity(visit.city);
      if (from && from.id !== to.id) {
        legs.push({ from, to, miles: visit.miles_from_previous ?? 0, mode: visit.travel_mode, loggedOn });
      }
      from = to;
    }
  }
  const automatic = appOpenLegs(
    opened.map((visit) => ({
      city: toCity(visit.city),
      miles: visit.miles_from_previous,
      openedAt: visit.created_at,
    })),
    trips.map((trip) => ({
      cityIds: trip.visits.map((visit) => visit.city.id),
      month: trip.month,
      days: addDays(trip.visits.map((visit) => visit.days)),
      startsOn: trip.starts_on,
      endsOn: trip.ends_on,
    })),
    isHomeAgain,
  );
  legs.push(...automatic.legs);
  mainCityLegs.push(...automatic.mainCityLegs);
  // Newest day first. Legs of one day stay in the order they were traveled.
  legs.sort((a, b) => b.loggedOn.localeCompare(a.loggedOn));
  mainCityLegs.sort((a, b) => b.loggedOn.localeCompare(a.loggedOn));
  return { total: legs.reduce((sum, leg) => sum + leg.miles, 0), legs, mainCityLegs };
}

/**
 * The city miles are counted from. Null until they have set a home. This and `setMainCity` read and
 * write the phone only, and must never call the server (PRD rule 20).
 */
export async function getMainCity(): Promise<MainCity | null> {
  const saved = await getSavedMainCity(await myId());
  return saved && { city: { ...saved.city, region: null, photo: null }, isChosen: saved.isChosen };
}

/** Null goes back to the one the phone works out. */
export async function setMainCity(cityId: number | null): Promise<MainCity> {
  if (cityId !== null && !cityById(cityId)) throw new DataError('not-found');
  await saveMainCity(await myId(), cityId);
  const mainCity = await getMainCity();
  // Going back to the one worked out needs a home to work it out from.
  if (!mainCity) throw new DataError('not-found');
  return mainCity;
}

/** Newest first. Includes trips planned in Strae once they end. */
export async function getPastTrips(): Promise<PastTrip[]> {
  return readPastTrips(null);
}

export async function getPastTrip(pastTripId: string): Promise<PastTrip> {
  const [trip] = await readPastTrips([pastTripId]);
  if (!trip) throw new DataError('not-found');
  return trip;
}

/** Only trips the user has confirmed, with anything near a home already taken out on the phone. */
export async function addPastTrips(trips: NewPastTrip[]): Promise<PastTrip[]> {
  const ids = await ask(supabase.rpc('add_past_trips', { trips: trips.map(toSend) }));
  const added = new Map((await readPastTrips(ids)).map((trip) => [trip.id, trip]));
  return ids.flatMap((id) => added.get(id) ?? []);
}

/** Saves a renamed or corrected trip whole. Merging and splitting are this, plus add and remove. */
export async function replacePastTrip(pastTripId: string, trip: NewPastTrip): Promise<PastTrip> {
  await ask(supabase.rpc('replace_past_trip', { past_trip_id: pastTripId, trip: toSend(trip) }));
  return getPastTrip(pastTripId);
}

export async function removePastTrip(pastTripId: string): Promise<void> {
  await ask(supabase.from('past_trips').delete().eq('id', pastTripId));
}

/** Removes every past trip that came from photos. */
export async function undoPhotoImport(): Promise<void> {
  await ask(supabase.from('past_trips').delete().eq('user_id', await myId()).eq('added_from', 'photos'));
}

/**
 * With miles counting on, tells us the city the app was opened in. Adults only, never a point.
 *
 * Near home it tells the server nothing, and only notes on the phone that the journey is over. Until
 * this phone knows home (`getMainCity` is null) it records nothing, because it could be at home.
 */
export async function recordCityVisit(cityId: number): Promise<void> {
  const city = cityById(cityId);
  if (!city) throw new DataError('not-found');
  const id = await myId();
  if (!(await getHome(id))) return;
  const home = await homeNear(id, city);
  if (home) return arrivedHome(id, home);
  await ask(supabase.rpc('record_city_visit', { city_id: cityId, from_main_city: await hasBeenHome(id) }));
  await leftHome(id, today());
}

// ---------- Helpers ----------

/** The user's row among friends with two on each side, or the first or last five. */
async function nearestOnBoard() {
  const board = (after: number) =>
    ask(supabase.rpc('get_board', { measure: 'cities', audience: 'friends', after }));
  const rows = await board(0);
  const mine = rows.find((row) => row.is_me);
  if (!mine) return [];
  const first = Math.max(1, Math.min(mine.line - 2, mine.people_count - 4));
  const last = first + 4;
  // A page has 50 rows, and the user's own comes along even when it is much further down.
  const page = last > 50 ? await board(first - 1) : rows;
  return page.filter((row) => row.line >= first && row.line <= last);
}

/** All of them, or only these. */
async function readPastTrips(ids: string[] | null): Promise<PastTrip[]> {
  // A long import would not fit in a web address, so then it reads all and picks.
  const onlyThese = ids !== null && ids.length <= 50;
  const request = supabase
    .from('past_trips')
    .select(`id, name, added_from, trip_id, month, visits(position, days, travel_mode, city:cities(${CITY}))`)
    .order('month', { ascending: false, nullsFirst: false })
    .order('starts_on', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false })
    .order('position', { referencedTable: 'visits' });
  const [rows, rankings] = await Promise.all([
    ask(onlyThese ? request.in('id', ids) : request),
    ask(supabase.from('rankings').select('city_id, past_trip_id, score')),
  ]);
  const cityScores = new Map(rankings.map((row) => [row.city_id, row.score]));
  const tripScores = new Map(rankings.map((row) => [row.past_trip_id, row.score]));
  const wanted = ids && new Set(ids);

  return rows
    .filter((row) => !wanted || wanted.has(row.id))
    .map((row) => {
      const stops = row.visits.map(({ city, days, travel_mode: mode }) => ({
        city: toCity(city),
        mode,
        days,
        score: cityScores.get(city.id) ?? null,
      }));
      return {
        id: row.id,
        name: row.name,
        addedFrom: row.added_from,
        tripId: row.trip_id,
        month: row.month,
        days: addDays(stops.map((stop) => stop.days)),
        stops,
        score: tripScores.get(row.id) ?? null,
      };
    });
}

/** Null when any of them is unknown, because a sum would then be too low. */
function addDays(days: (number | null)[]): number | null {
  return days.reduce((sum, each) => (sum === null || each === null ? null : sum + each), 0);
}

function toSend({ name, addedFrom, month, stops }: NewPastTrip) {
  return {
    name,
    added_from: addedFrom,
    month,
    stops: stops.map(({ cityId, days }) => ({ city_id: cityId, days })),
  };
}

/** Newest first. A trip without a month belongs to no year. */
function yearsOf(trips: PastTrip[]): HomeScroll['years'] {
  const years = new Map<number, { cities: Set<number>; days: number | null }>();
  for (const { month, days, stops } of trips) {
    if (month === null) continue;
    const year = Number(month.slice(0, 4));
    const known = years.get(year) ?? { cities: new Set(), days: null };
    stops.forEach(({ city }) => known.cities.add(city.id));
    if (days !== null) known.days = (known.days ?? 0) + days;
    years.set(year, known);
  }
  return [...years]
    .sort(([a], [b]) => b - a)
    .map(([year, { cities, days }]) => ({ year, cities: cities.size, daysAway: days }));
}

async function citiesById(ids: number[]): Promise<Map<number, City>> {
  if (ids.length === 0) return new Map();
  const rows = await ask(supabase.from('cities').select(CITY).in('id', [...new Set(ids)]));
  return new Map(rows.map((row) => [row.id, toCity(row)]));
}
