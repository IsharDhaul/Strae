// Sample trips, so every S7 screen can be opened without an account. Only a development build has
// them: open strae://trips/sample.

import { openSampleRemoval, resetSampleChats } from '@/components/chat/sample-chat';
import { changeSample, HIDDEN_PIN, hiddenStop, readSample, resetSamples } from '@/components/trip/sample-trips';
import type { TripSource } from '@/components/trip/trip-source';
import { fitsHours } from '@/components/trip/words';
import { me } from '@/lib/sample/people';
import { hoursFromNow, respond } from '@/lib/sample/tools';
import { sampleTripLikes } from '@/lib/sample/trips';
import { DataError, type PlanDay, type Stop, type Trip, type TripLikes } from '@/lib/shapes';

/** What `sample-offline` finds on the phone. */
export const sampleSavedCopy = (tripId: string) =>
  tripId === 'sample-offline' ? { savedAt: hoursFromNow(-1), trip: readSample(tripId) } : null;

export const sampleSource: TripSource = {
  isSample: true,
  getMyId: () => Promise.resolve(me.id),
  async getTrip(tripId) {
    await respond(undefined);
    if (tripId === 'sample-offline') throw new DataError('offline');
    return readSample(tripId);
  },
  getLikes: (tripId) => respond(readSample(tripId).members.length > 1 ? sampleTripLikes : noLikes),
  hiddenPins: (tripId) => (tripId === 'sample-member' ? { [hiddenStop.id]: HIDDEN_PIN } : {}),
  updateTrip: (tripId, { startsFrom, dates, ...changes }) =>
    change(tripId, (trip) => ({
      ...trip,
      ...changes,
      ...(dates !== undefined && { startsOn: dates?.startsOn ?? null, endsOn: dates?.endsOn ?? null }),
      // Only the search knows a city's name, and it needs an account.
      ...(startsFrom?.kind === 'home' && { startsFrom }),
    })),
  updateMySettings: (tripId, settings) =>
    change(tripId, (trip) => ({ ...trip, mySettings: { ...trip.mySettings, ...settings } })),
  async leaveTrip() {
    // Back to how they were, so the way out can be tried again.
    resetSamples();
    resetSampleChats();
    return respond(undefined);
  },
  createInvite: () => respond({ url: 'strae://invite/sample', expiresAt: hoursFromNow(24 * 7) }),
  moveStop: (tripId, stopId, day, startsAt) => change(tripId, (trip) => moved(trip, stopId, day, startsAt)),
  async removeStop(tripId, stopId) {
    if (readSample(tripId).members.length > 1) {
      return respond({ kind: 'vote', votes: openSampleRemoval(tripId, stopId) });
    }
    return { kind: 'done', trip: await change(tripId, (trip) => withDays(trip, (stops) => stops.filter(({ id }) => id !== stopId))) };
  },
};

const noLikes: TripLikes = { places: [], members: [] };

function change(tripId: string, edit: (trip: Trip) => Trip): Promise<Trip> {
  return respond(changeSample(tripId, edit));
}

function withDays(trip: Trip, edit: (stops: Stop[], day: PlanDay) => Stop[]): Trip {
  if (!trip.plan) return trip;
  const days = trip.plan.days.map((day) => {
    const stops = edit(day.stops, day);
    // The way to a stop is only known from the stop that used to be before it.
    const before = new Map(day.stops.map((stop, index) => [stop.id, day.stops[index - 1]?.id]));
    const joined = stops.map((stop, index) =>
      before.has(stop.id) && before.get(stop.id) === stops[index - 1]?.id ? stop : { ...stop, travel: null },
    );
    const costs = stops.flatMap(({ cost }) => cost ?? []);
    const cost = costs.length > 0 ? { ...costs[0], amount: costs.reduce((sum, { amount }) => sum + amount, 0) } : null;
    return { ...day, stops: joined, cost };
  });
  return { ...trip, plan: { ...trip.plan, days } };
}

const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
const clockOf = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

/** Stands in for the planner's own check, with only two of its rules: opening hours and no overlap. */
function moved(trip: Trip, stopId: string, toDay: string, startsAt: string): Trip {
  const old = trip.plan?.days.flatMap(({ stops }) => stops).find(({ id }) => id === stopId);
  if (!old) throw new DataError('not-found');
  const end = minutesOf(startsAt) + minutesOf(old.endsAt) - minutesOf(old.startsAt);
  if (end >= 24 * 60) throw new DataError('does-not-fit');
  const stop = { ...old, startsAt, endsAt: clockOf(end) };
  const others = trip.plan?.days.find(({ day }) => day === toDay)?.stops.filter(({ id }) => id !== stopId) ?? [];
  const overlaps = others.some((other) => other.startsAt < stop.endsAt && stop.startsAt < other.endsAt);
  if (overlaps || !fitsHours(stop.place?.hours ?? null, toDay, stop.startsAt, stop.endsAt)) throw new DataError('does-not-fit');
  return withDays(trip, (stops, { day }) => {
    const rest = stops.filter(({ id }) => id !== stopId);
    return day === toDay ? [...rest, stop].sort((a, b) => a.startsAt.localeCompare(b.startsAt)) : rest;
  });
}
