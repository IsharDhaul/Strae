// Trips, their plans, invites and Want to go. Sample data until B5 makes it real. Finished
// trips also show up as past trips in globe.ts.

import {
  DataError,
  HIGHEST_TRIP_BUDGET,
  type CityOrPlace,
  type ClockTime,
  type Day,
  type Invite,
  type InvitePreview,
  type Money,
  type NewTrip,
  type NewWantToGoReason,
  type PlanChange,
  type PlanCounts,
  type StartsFrom,
  type Trip,
  type TripChanges,
  type TripDates,
  type TripLikes,
  type TripMemberSettings,
  type TripSummary,
  type WantToGo,
  type WantToGoReason,
} from '../shapes';
import { ana, me, samplePeople } from '../sample/people';
import { oaxaca, sampleCities, samplePlaces } from '../sample/places';
import { currentAccount, state } from '../sample/state';
import { dayFromNow, daysBetween, found, hoursFromNow, newId, respond } from '../sample/tools';
import { samplePlan, sampleTripLikes } from '../sample/trips';
import { creditOf, openVote, putIn, saveTrip, takeOut, tripById } from '../sample/votes';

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
    startsOn: trip.dates?.startsOn ?? null,
    endsOn: trip.dates?.endsOn ?? null,
    phase: 'forming',
    members: [me],
    openVotes: 0,
    ideaCount: 0,
    ownerId: me.id,
    contributorIds: [],
    budget: trip.budget ?? usualBudget(trip.dates),
    startsFrom: toStartsFrom(trip.startsFrom),
    straeMaySuggest: true,
    mySettings: { voteNotifications: true, keepOffline: true },
    plan: null,
    ideas: [],
  };
  state.trips = [...state.trips, created];
  return respond(created);
}

/** Any member, but the dates and the budget are for the owner and contributors: `not-allowed` for others. */
export async function updateTrip(tripId: string, { startsFrom, dates, ...changes }: TripChanges): Promise<Trip> {
  const trip = tripById(tripId);
  if ((dates !== undefined || changes.budget !== undefined) && !helpsRun(trip)) {
    throw new DataError('not-allowed');
  }
  const { startsOn, endsOn } = dates === undefined ? trip : (dates ?? { startsOn: null, endsOn: null });
  return respond(
    saveTrip({
      ...trip,
      ...changes,
      startsOn,
      endsOn,
      startsFrom: startsFrom ? toStartsFrom(startsFrom) : trip.startsFrom,
    }),
  );
}

/** For the owner only. A contributor can change the dates and the budget, and nothing else extra. */
export async function setContributor(tripId: string, personId: string, isContributor: boolean): Promise<Trip> {
  const trip = ownedTrip(tripId);
  const person = memberOf(trip, personId);
  const others = trip.contributorIds.filter((id) => id !== person.id);
  return respond(saveTrip({ ...trip, contributorIds: isContributor ? [...others, person.id] : others }));
}

/** For the owner only. They stay on the trip as an ordinary member. */
export async function handOverTrip(tripId: string, toPersonId: string): Promise<Trip> {
  const trip = ownedTrip(tripId);
  return respond(saveTrip({ ...trip, ownerId: memberOf(trip, toPersonId).id }));
}

export async function updateMyTripSettings(tripId: string, settings: Partial<TripMemberSettings>): Promise<Trip> {
  const trip = tripById(tripId);
  return respond(saveTrip({ ...trip, mySettings: { ...trip.mySettings, ...settings } }));
}

/** For the owner only. */
export async function removeMember(tripId: string, personId: string): Promise<Trip> {
  const trip = ownedTrip(tripId);
  return respond(
    saveTrip({
      ...trip,
      members: trip.members.filter((person) => person.id !== personId),
      contributorIds: trip.contributorIds.filter((id) => id !== personId),
    }),
  );
}

/**
 * An owner who leaves can pick the next owner. With null, it goes to whoever joined next. Ignored for
 * anyone else. A trip with nobody left is deleted.
 */
export async function leaveTrip(tripId: string, nextOwnerId: string | null = null): Promise<void> {
  const trip = tripById(tripId);
  if (nextOwnerId !== null && trip.ownerId === me.id) memberOf(trip, nextOwnerId);
  state.trips = state.trips.filter((trip) => trip.id !== tripId);
  return respond(undefined);
}

/** For the owner only. Removes it for everyone. */
export async function deleteTrip(tripId: string): Promise<void> {
  state.trips = state.trips.filter((trip) => trip.id !== tripId);
  return respond(undefined);
}

/** "From clips the group liked", for this trip's city. */
export async function getTripLikes(tripId: string): Promise<TripLikes> {
  const trip = tripById(tripId);
  if (trip.id === 'sample-trip-lisbon') return respond(sampleTripLikes);
  return respond({ places: [], members: trip.members.map((person) => ({ person, likedClips: 0 })) });
}

/**
 * "You've liked 23 Venice clips", for the new-trip screen. Only yours, because nobody has joined yet.
 * Once they have, `getTripLikes` has everyone's, and the plan is built from all of them.
 */
export async function getLikedClipCount(cityId: number): Promise<number> {
  return respond(state.clips.filter((clip) => clip.isLiked && clip.city.id === cityId).length);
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

/**
 * In a group, the owner or a contributor can drop an idea the group voted for, with no new vote.
 * Throws `not-allowed` for other members.
 */
export async function removeIdea(tripId: string, ideaId: string): Promise<Trip> {
  const trip = tripById(tripId);
  if (trip.members.length > 1 && !helpsRun(trip)) throw new DataError('not-allowed');
  return respond(saveTrip({ ...trip, ideas: trip.ideas.filter((idea) => idea.id !== ideaId) }));
}

/** Lasts seven days. */
export async function createInvite(tripId: string): Promise<Invite> {
  return respond({ url: `https://example.com/sample-invite/${tripId}`, expiresAt: hoursFromNow(7 * 24) });
}

/**
 * What the invite card shows before joining. Throws `expired`, or `not-found` for a link that was
 * cancelled. Only `joinTrip` finds out that a trip is full.
 */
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

/** Throws `trip-full` as well as what `getInvite` does. The sample adds you to its Lisbon trip, whatever the token. */
export async function joinTrip(token: string): Promise<Trip> {
  return respond(state.trips[0]);
}

/** Newest first. */
export async function getWantToGo(): Promise<WantToGo[]> {
  return respond(state.wantToGo);
}

export async function addWantToGo(what: CityOrPlace, why: NewWantToGoReason): Promise<WantToGo> {
  const entry: WantToGo = { id: newId('want'), what, why: toReason(why), addedAt: new Date().toISOString() };
  state.wantToGo = [entry, ...state.wantToGo];
  return respond(entry);
}

export async function removeWantToGo(wantToGoId: string): Promise<void> {
  state.wantToGo = state.wantToGo.filter((entry) => entry.id !== wantToGoId);
  return respond(undefined);
}

function toReason(why: NewWantToGoReason): WantToGoReason {
  switch (why.kind) {
    case 'clip':
      return { kind: 'clip', clip: creditOf(why.clipId) ?? { clipId: why.clipId, by: null } };
    case 'friend':
      return { kind: 'friend', friend: found(samplePeople.find((person) => person.id === why.friendId)) };
    case 'search':
      return why;
  }
}

function helpsRun(trip: Trip): boolean {
  return trip.ownerId === me.id || trip.contributorIds.includes(me.id);
}

function ownedTrip(tripId: string): Trip {
  const trip = tripById(tripId);
  if (trip.ownerId !== me.id) throw new DataError('not-allowed');
  return trip;
}

function memberOf(trip: Trip, personId: string) {
  return found(trip.members.find((person) => person.id === personId));
}

/** Someone's own daily budget times the days, the starting number for a trip they create. */
function usualBudget(dates: TripDates | null): Money | null {
  const daily = currentAccount().travelStyle.dailyBudget;
  if (!daily || !dates) return null;
  const amount = Math.min(daily.amount * daysBetween(dates.startsOn, dates.endsOn), HIGHEST_TRIP_BUDGET);
  return { ...daily, amount };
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
