// The globe, past trips, miles and the scroll under Home. Sample data until B3 makes it real.
// The next trip comes from trips.ts. Photos and exact dates never pass through here (PRD rule 16).

import type { City, Globe, GlobeCounts, HomeScroll, MainCity, Miles, NewPastTrip, PastTrip } from '../shapes';
import { sampleMainCity, sampleMainCityLegs, sampleMiles } from '../sample/globe';
import { ana, ben, cleo, me } from '../sample/people';
import { hanoi, kyoto, lisbon, oaxaca, sampleCities } from '../sample/places';
import { state } from '../sample/state';
import { found, newId, respond } from '../sample/tools';

export async function getGlobe(): Promise<Globe> {
  const cities = visitedCities();
  return respond({
    counts: counts(cities),
    lights: cities.map((city) => ({
      city,
      pastTripIds: state.pastTrips
        .filter((trip) => trip.stops.some((stop) => stop.city.id === city.id))
        .map((trip) => trip.id),
    })),
    rings: state.wantToGo.map((entry) => (entry.what.kind === 'city' ? entry.what.city : entry.what.place.city)),
    routes: state.pastTrips
      .filter((trip) => trip.stops.length > 1)
      .map((trip) => ({ pastTripId: trip.id, name: trip.name, cities: trip.stops.map((stop) => stop.city) })),
  });
}

export async function getHomeScroll(): Promise<HomeScroll> {
  const cities = visitedCities().length;
  return respond({
    standing: {
      position: 2,
      outOf: 4,
      nearest: [
        { position: 1, person: ana, value: cities + 3, countries: 5, daysAway: 40 },
        { position: 2, person: me, value: cities, countries: counts(visitedCities()).countries, daysAway: counts(visitedCities()).daysAway },
        { position: 3, person: ben, value: Math.max(cities - 1, 0), countries: 3, daysAway: null },
      ],
    },
    bestCities: [
      { city: kyoto, score: 9.4 },
      { city: lisbon, score: 8.1 },
    ],
    years: [{ year: new Date().getFullYear(), cities, daysAway: counts(visitedCities()).daysAway }],
    friendActivity: [
      { id: 'sample-activity-1', person: cleo, did: 'finished-trip', city: oaxaca },
      { id: 'sample-activity-2', person: ana, did: 'ranked-city', city: hanoi },
    ],
  });
}

/** Leaves out the miles to and from the user's main city, which only the phone can work out. See `Miles`. */
export async function getMiles(): Promise<Miles> {
  return respond({ total: totalMiles(), legs: sampleMiles, mainCityLegs: sampleMainCityLegs });
}

/**
 * The city miles are counted from. Null until they have set a home. This and `setMainCity` read and
 * write the phone only, and must never call the server (PRD rule 20).
 */
export async function getMainCity(): Promise<MainCity | null> {
  return respond(state.mainCity);
}

/** Ishar's proposal, to agree on the call. Null goes back to the one the phone works out. */
export async function setMainCity(cityId: number | null): Promise<MainCity> {
  state.mainCity =
    cityId === null
      ? sampleMainCity
      : { city: found(sampleCities.find((city) => city.id === cityId)), isChosen: true };
  return respond(state.mainCity);
}

/** Newest first. Includes trips planned in Strae once they end. */
export async function getPastTrips(): Promise<PastTrip[]> {
  return respond(state.pastTrips);
}

export async function getPastTrip(pastTripId: string): Promise<PastTrip> {
  return respond(found(state.pastTrips.find((trip) => trip.id === pastTripId)));
}

/** Only trips the user has confirmed, with anything near home already taken out on the phone. */
export async function addPastTrips(trips: NewPastTrip[]): Promise<PastTrip[]> {
  const added = trips.map((trip) => toPastTrip(newId('past'), trip));
  state.pastTrips = [...added, ...state.pastTrips];
  return respond(added);
}

/** Saves a renamed or corrected trip whole. Merging and splitting are this, plus add and remove. */
export async function replacePastTrip(pastTripId: string, trip: NewPastTrip): Promise<PastTrip> {
  const replaced = toPastTrip(pastTripId, trip);
  state.pastTrips = state.pastTrips.map((old) => (old.id === pastTripId ? replaced : old));
  return respond(replaced);
}

export async function removePastTrip(pastTripId: string): Promise<void> {
  state.pastTrips = state.pastTrips.filter((trip) => trip.id !== pastTripId);
  return respond(undefined);
}

/** Removes every past trip that came from photos. */
export async function undoPhotoImport(): Promise<void> {
  state.pastTrips = state.pastTrips.filter((trip) => trip.addedFrom !== 'photos');
  return respond(undefined);
}

/** With miles counting on, tells us the city the app was opened in. Adults only, never a point. */
export async function recordCityVisit(cityId: number): Promise<void> {
  return respond(undefined);
}

function visitedCities(): City[] {
  const byId = new Map(state.pastTrips.flatMap((trip) => trip.stops.map((stop) => [stop.city.id, stop.city])));
  return [...byId.values()];
}

function totalMiles(): number {
  return sampleMiles.reduce((total, leg) => total + leg.miles, 0);
}

function counts(cities: City[]): GlobeCounts {
  const known = state.pastTrips.filter((trip) => trip.days !== null);
  return {
    cities: cities.length,
    countries: new Set(cities.map((city) => city.countryCode)).size,
    daysAway: known.length === 0 ? null : known.reduce((total, trip) => total + (trip.days ?? 0), 0),
    miles: totalMiles(),
  };
}

function toPastTrip(id: string, { stops, ...trip }: NewPastTrip): PastTrip {
  const days = stops.some((stop) => stop.days === null)
    ? null
    : stops.reduce((total, stop) => total + (stop.days ?? 0), 0);
  return {
    ...trip,
    id,
    tripId: null,
    days,
    score: null,
    stops: stops.map((stop) => ({
      city: found(sampleCities.find((city) => city.id === stop.cityId)),
      days: stop.days,
      score: null,
    })),
  };
}
