// Trips, their plans, invites and Want to go. Sample data until B5 makes it real. Finished
// trips also show up as past trips in globe.ts.

import {
  DataError,
  type CityOrPlace,
  type ClockTime,
  type Day,
  type Invite,
  type InvitePreview,
  type NewTrip,
  type PlanChange,
  type PlanCounts,
  type StartsFrom,
  type Trip,
  type TripChanges,
  type TripMemberSettings,
  type TripSummary,
  type WantToGo,
  type WantToGoReason,
} from '../shapes';
import { ana, me } from '../sample/people';
import { oaxaca, sampleCities, samplePlaces } from '../sample/places';
import { currentAccount, state } from '../sample/state';
import { dayFromNow, daysBetween, found, hoursFromNow, newId, respond } from '../sample/tools';
import { samplePlan } from '../sample/trips';
import { openVote, putIn, saveTrip, takeOut, tripById } from '../sample/votes';

/** Trips ahead, soonest first, then the ones with no dates yet. */
export async function getTrips(): Promise<TripSummary[]> {
  return respond(state.trips);
}

export async function getTrip(tripId: string): Promise<Trip> {
  return respond(tripById(tripId));
}

/** Starts empty. To have it planned, call `buildPlan` next. */
export async function createTrip(trip: NewTrip): Promise<Trip> {
  const destination = cityById(trip.cityId);
  const created: Trip = {
    id: newId('trip'),
    name: trip.name ?? `Sample trip to ${destination.name}`,
    destination,
    startsOn: trip.startsOn,
    endsOn: trip.endsOn,
    phase: 'forming',
    members: [me],
    openVotes: 0,
    ideaCount: 0,
    ownerId: me.id,
    startsFrom: toStartsFrom(trip.startsFrom),
    straeMaySuggest: true,
    mySettings: { voteNotifications: true, keepOffline: true },
    plan: null,
    ideas: [],
  };
  state.trips = [...state.trips, created];
  return respond(created);
}

/** Changing the dates is for the owner only. */
export async function updateTrip(tripId: string, { startsFrom, ...changes }: TripChanges): Promise<Trip> {
  const trip = tripById(tripId);
  return respond(
    saveTrip({ ...trip, ...changes, startsFrom: startsFrom ? toStartsFrom(startsFrom) : trip.startsFrom }),
  );
}

export async function updateMyTripSettings(tripId: string, settings: Partial<TripMemberSettings>): Promise<Trip> {
  const trip = tripById(tripId);
  return respond(saveTrip({ ...trip, mySettings: { ...trip.mySettings, ...settings } }));
}

/** For the owner only. */
export async function removeMember(tripId: string, personId: string): Promise<Trip> {
  const trip = tripById(tripId);
  return respond(saveTrip({ ...trip, members: trip.members.filter((person) => person.id !== personId) }));
}

export async function leaveTrip(tripId: string): Promise<void> {
  state.trips = state.trips.filter((trip) => trip.id !== tripId);
  return respond(undefined);
}

/** For the owner only. Removes it for everyone. */
export async function deleteTrip(tripId: string): Promise<void> {
  state.trips = state.trips.filter((trip) => trip.id !== tripId);
  return respond(undefined);
}

/** What the building screen says while `buildPlan` runs. */
export async function getPlanCounts(tripId: string): Promise<PlanCounts> {
  const { startsOn, endsOn } = tripById(tripId);
  return respond({ likedClips: 14, places: 86, days: startsOn && endsOn ? daysBetween(startsOn, endsOn) : 3 });
}

/**
 * Takes up to 25 seconds. Throws `not-allowed` until the user has agreed to AI planning. The
 * sample gives every trip the same Lisbon plan, and treats every idea as used.
 */
export async function buildPlan(tripId: string): Promise<Trip> {
  if (currentAccount().allowsAiPlanning !== true) throw new DataError('not-allowed');
  return respond(saveTrip({ ...tripById(tripId), phase: 'planned', plan: samplePlan, ideas: [] }));
}

/** Free for any member, with no vote. Throws `does-not-fit` when the new time breaks the plan. */
export async function moveStop(tripId: string, stopId: string, day: Day, startsAt: ClockTime): Promise<Trip> {
  const trip = tripById(tripId);
  if (!trip.plan) throw new DataError('not-found');
  const stop = found(trip.plan.days.flatMap((planDay) => planDay.stops).find((old) => old.id === stopId));
  const moved = { ...stop, startsAt, endsAt: addMinutes(startsAt, minutesOf(stop.endsAt) - minutesOf(stop.startsAt)) };
  const days = trip.plan.days.map((planDay) => {
    const stops = planDay.stops.filter((old) => old.id !== stopId);
    if (planDay.day === day) stops.push(moved);
    return { ...planDay, stops: stops.sort((a, b) => a.startsAt.localeCompare(b.startsAt)) };
  });
  return respond(saveTrip({ ...trip, plan: { ...trip.plan, days } }));
}

export async function removeStop(tripId: string, stopId: string): Promise<PlanChange> {
  const trip = tripById(tripId);
  if (!trip.plan) throw new DataError('not-found');
  const stop = found(trip.plan.days.flatMap((planDay) => planDay.stops).find((old) => old.id === stopId));
  if (trip.members.length > 1) {
    return respond({ kind: 'vote', votes: [openVote(trip, { kind: 'remove', stopId }, stop.place, me)] });
  }
  return respond({ kind: 'done', trip: takeOut(tripId, stopId) });
}

/**
 * Add to trip. `clipId` is the clip the places came from, if there was one. A trip with no dates
 * keeps them in `ideas` until it has a plan.
 */
export async function addPlaces(tripId: string, placeIds: string[], clipId: string | null): Promise<PlanChange> {
  const trip = tripById(tripId);
  const places = placeIds.map((placeId) => found(samplePlaces.find((place) => place.id === placeId)));
  if (trip.members.length > 1) {
    return respond({ kind: 'vote', votes: places.map((place) => openVote(trip, { kind: 'add' }, place, me, clipId)) });
  }
  places.forEach((place) => putIn(tripId, place, 'Sample: you added it', clipId, me));
  return respond({ kind: 'done', trip: tripById(tripId) });
}

/** Solo trips only for now. How a group drops an idea it voted for is still to agree. */
export async function removeIdea(tripId: string, ideaId: string): Promise<Trip> {
  const trip = tripById(tripId);
  if (trip.members.length > 1) throw new DataError('not-allowed');
  return respond(saveTrip({ ...trip, ideas: trip.ideas.filter((idea) => idea.id !== ideaId) }));
}

/** Lasts seven days. */
export async function createInvite(tripId: string): Promise<Invite> {
  return respond({ url: `https://example.com/sample-invite/${tripId}`, expiresAt: hoursFromNow(7 * 24) });
}

/** What the invite card shows before joining. Throws `expired` or `trip-full`. */
export async function getInvite(token: string): Promise<InvitePreview> {
  return respond({
    tripName: 'Sample trip you are invited to',
    destination: oaxaca,
    invitedBy: ana,
    memberCount: 3,
    startsOn: dayFromNow(60),
    endsOn: dayFromNow(65),
  });
}

/** The sample adds you to its Lisbon trip, whatever the token. */
export async function joinTrip(token: string): Promise<Trip> {
  return respond(state.trips[0]);
}

/** Newest first. */
export async function getWantToGo(): Promise<WantToGo[]> {
  return respond(state.wantToGo);
}

export async function addWantToGo(what: CityOrPlace, why: WantToGoReason): Promise<WantToGo> {
  const entry: WantToGo = { id: newId('want'), what, why, addedAt: new Date().toISOString() };
  state.wantToGo = [entry, ...state.wantToGo];
  return respond(entry);
}

export async function removeWantToGo(wantToGoId: string): Promise<void> {
  state.wantToGo = state.wantToGo.filter((entry) => entry.id !== wantToGoId);
  return respond(undefined);
}

function cityById(cityId: number) {
  return found(sampleCities.find((city) => city.id === cityId));
}

function toStartsFrom(from: NewTrip['startsFrom']): StartsFrom {
  return from.kind === 'home' ? from : { kind: 'city', city: cityById(from.cityId) };
}

function minutesOf(time: ClockTime): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

function addMinutes(time: ClockTime, minutes: number): ClockTime {
  const total = Math.min(minutesOf(time) + minutes, 23 * 60 + 59);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}
