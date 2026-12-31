// Trips, invites and Want to go. Real, except the four plan functions at the end, which wait for the
// planner (C8). Finished trips also show up as past trips in globe.ts.

import { daysOf, stillAheadFrom, today } from '../dates';
import { linkTo } from '../links';
import { ask, askCount, myId } from '../request';
import {
  CITY,
  CREDIT,
  PERSON,
  PLACE,
  toCity,
  toCredit,
  toMoney,
  toPerson,
  toPersonOrNull,
  toPlace,
  toPlaceOr18Plus,
  toPrice,
} from '../rows';
import {
  DataError,
  HIGHEST_TRIP_BUDGET,
  type CityOrPlace,
  type ClipCredit,
  type ClockTime,
  type Day,
  type Invite,
  type InvitePreview,
  type JourneyLeg,
  type Money,
  type NewTrip,
  type NewWantToGoReason,
  type Person,
  type Place,
  type Plan,
  type PlanChange,
  type PlanCounts,
  type Price,
  type Stop,
  type Trip,
  type TripChanges,
  type TripDates,
  type TripLikes,
  type TripMemberSettings,
  type TripPhase,
  type TripSummary,
  type WantToGo,
  type WantToGoReason,
} from '../shapes';
import { samplePlan } from '../sample/trips';
import { supabase } from '../supabase';
import { readVotes } from '../votes';

/** Trips ahead, soonest first, then the ones with no dates yet. One that just ended stays until the globe has it. */
export async function getTrips(): Promise<TripSummary[]> {
  const rows = await ask(
    supabase
      .from('trips')
      .select(SUMMARY)
      .or(`ends_on.is.null,ends_on.gte.${stillAheadFrom()}`)
      .eq('polls.status', 'open')
      .order('starts_on', { nullsFirst: false })
      .order('created_at')
      .order('joined_at', { referencedTable: 'members' })
      .order('user_id', { referencedTable: 'members' }),
  );
  return rows.map(toSummary);
}

export async function getTrip(tripId: string): Promise<Trip> {
  const me = await myId();
  const [row, likes] = await Promise.all([
    ask(
      supabase
        .from('trips')
        .select(
          `${SUMMARY}, owner_id, budget_amount, budget_currency, strae_may_suggest, starts_from:cities!trips_starts_from_city_id_fkey(${CITY}), kept:trip_ideas(id, clip_id, is_from_strae, place:places(${PLACE}), adder:people!trip_ideas_added_by_fkey(${PERSON}))`,
        )
        .eq('id', tripId)
        .eq('polls.status', 'open')
        .order('joined_at', { referencedTable: 'members' })
        .order('user_id', { referencedTable: 'members' })
        .order('created_at', { referencedTable: 'kept' })
        .single(),
    ),
    ask(supabase.rpc('get_trip_likes', { trip_id: tripId })),
  ]);
  const summary = toSummary(row);
  const mine = row.members.find((member) => member.user_id === me);
  // Someone who just left can still be reading.
  if (!mine) throw new DataError('not-found');
  return {
    ...summary,
    ownerId: row.owner_id ?? '',
    contributorIds: row.members.filter((member) => member.is_contributor).map((member) => member.user_id),
    joinedAt: Object.fromEntries(row.members.map((member) => [member.user_id, member.joined_at])),
    budget: toMoney(row.budget_amount, row.budget_currency),
    startsFrom: row.starts_from ? { kind: 'city', city: toCity(row.starts_from) } : { kind: 'home' },
    straeMaySuggest: row.strae_may_suggest,
    mySettings: { voteNotifications: mine.vote_notifications, keepOffline: mine.keep_offline },
    plan: row.plan_checked_at ? await readPlan(summary, row.plan_checked_at, likes) : null,
    ideas: row.kept.map((idea) => ({
      id: idea.id,
      place: toPlaceOr18Plus(idea.place),
      clipId: idea.clip_id,
      addedBy: idea.is_from_strae ? 'strae' : toPersonOrNull(idea.adder),
    })),
  };
}

/**
 * Starts empty. To have it planned, call `buildPlan` next. Safe to call again with the same `id` when
 * the first try failed.
 */
export async function createTrip(trip: NewTrip): Promise<Trip> {
  const me = await myId();
  const [destination, budget, placeIds] = await Promise.all([
    ask(supabase.from('cities').select('name').eq('id', trip.cityId).single()),
    trip.budget ?? usualBudget(trip.dates),
    placesToStartFrom(trip),
  ]);
  const { id } = trip;
  const row = {
    id,
    owner_id: me,
    name: trip.name ?? destination.name,
    city_id: trip.cityId,
    starts_on: trip.dates?.startsOn,
    ends_on: trip.dates?.endsOn,
    starts_from_city_id: trip.startsFrom.kind === 'city' ? trip.startsFrom.cityId : null,
    budget_amount: budget?.amount,
    budget_currency: budget?.currency,
  };
  const { error, status } = await supabase.from('trips').insert(row);
  if (error?.code === '23505') {
    // The first try did arrive. It is replaced, because the form may have changed since.
    await deleteTrip(id);
    await ask(supabase.from('trips').insert(row).select('id').single());
  } else {
    await ask(Promise.resolve({ data: null, error, status }));
  }
  if (placeIds.length > 0) {
    const clipId = trip.startedFrom?.kind === 'clip' ? trip.startedFrom.clipId : undefined;
    await ask(supabase.rpc('add_trip_ideas', { trip_id: id, place_ids: placeIds, clip_id: clipId }));
  }
  return getTrip(id);
}

/** Any member, but the dates and the budget are for the owner and contributors: `not-allowed` for others. */
export async function updateTrip(tripId: string, changes: TripChanges): Promise<Trip> {
  const { name, straeMaySuggest, dates, startsFrom } = changes;
  const budget = changes.budget === undefined && dates ? await firstBudget(tripId, dates) : changes.budget;
  const row = {
    name,
    strae_may_suggest: straeMaySuggest,
    // Undefined is left as it is. Null takes it off.
    ...(budget !== undefined && { budget_amount: budget?.amount ?? null, budget_currency: budget?.currency ?? null }),
    ...(dates !== undefined && { starts_on: dates?.startsOn ?? null, ends_on: dates?.endsOn ?? null }),
    ...(startsFrom && { starts_from_city_id: startsFrom.kind === 'city' ? startsFrom.cityId : null }),
  };
  if (Object.values(row).some((value) => value !== undefined)) {
    await ask(supabase.from('trips').update(row).eq('id', tripId).select('id').single());
  }
  return getTrip(tripId);
}

/** For the owner only. A contributor can change the dates and the budget, and nothing else extra. */
export async function setContributor(tripId: string, personId: string, isContributor: boolean): Promise<Trip> {
  await changeMember(tripId, personId, { is_contributor: isContributor });
  return getTrip(tripId);
}

/** For the owner only. They stay on the trip as an ordinary member. */
export async function handOverTrip(tripId: string, toPersonId: string): Promise<Trip> {
  await ask(supabase.from('trips').update({ owner_id: toPersonId }).eq('id', tripId).select('id').single());
  return getTrip(tripId);
}

export async function updateMyTripSettings(tripId: string, settings: Partial<TripMemberSettings>): Promise<Trip> {
  if (settings.voteNotifications !== undefined || settings.keepOffline !== undefined) {
    await changeMember(tripId, await myId(), {
      vote_notifications: settings.voteNotifications,
      keep_offline: settings.keepOffline,
    });
  }
  return getTrip(tripId);
}

/** For the owner only. */
export async function removeMember(tripId: string, personId: string): Promise<Trip> {
  const removed = await ask(
    supabase.from('trip_members').delete().eq('trip_id', tripId).eq('user_id', personId).select('user_id'),
  );
  // The database skips rows the user may not remove, without an error.
  if (removed.length === 0) throw new DataError('not-allowed');
  return getTrip(tripId);
}

/**
 * An owner who leaves can pick the next owner. With null, it goes to whoever joined next. Ignored for
 * anyone else. A trip with nobody left is deleted.
 */
export async function leaveTrip(tripId: string, nextOwnerId: string | null = null): Promise<void> {
  await ask(supabase.rpc('leave_trip', { trip_id: tripId, next_owner_id: nextOwnerId ?? undefined }));
}

/** For the owner only. Removes it for everyone. */
export async function deleteTrip(tripId: string): Promise<void> {
  const deleted = await ask(supabase.from('trips').delete().eq('id', tripId).select('id'));
  if (deleted.length === 0) throw new DataError('not-allowed');
}

/** "From clips the group liked", for this trip's city. */
export async function getTripLikes(tripId: string): Promise<TripLikes> {
  const [members, likes, hidden] = await Promise.all([
    readMembers(tripId),
    readLikes(tripId),
    // Only someone under 18 gets any. The database never says which place it is.
    ask(supabase.rpc('get_hidden_trip_likes', { trip_id: tripId })),
  ]);
  const places = new Map<string, { place: Place; likedBy: Set<string>; clips: ClipCredit[] }>();
  for (const { clip, userIds, shown } of likes) {
    for (const place of shown) {
      const known = places.get(place.id) ?? { place, likedBy: new Set(), clips: [] };
      userIds.forEach((id) => known.likedBy.add(id));
      known.clips.push(clip);
      places.set(place.id, known);
    }
  }
  return {
    places: [
      ...places.values(),
      ...hidden.map(({ liked_by: likedBy }) => ({ place: null, likedBy: new Set(likedBy), clips: [] })),
    ]
      .sort((a, b) => b.likedBy.size - a.likedBy.size)
      .map((liked) => ({ ...liked, likedBy: members.filter((person) => liked.likedBy.has(person.id)) })),
    members: members.map((person) => ({
      person,
      likedClips: likes.filter(({ userIds }) => userIds.includes(person.id)).length,
    })),
  };
}

/**
 * "You've liked 23 Venice clips", for the new-trip screen. Only yours, because nobody has joined yet.
 * Once they have, `getTripLikes` has everyone's, and the plan is built from all of them.
 */
export async function getLikedClipCount(cityId: number): Promise<number> {
  return askCount(
    supabase
      .from('interactions')
      .select('clips!inner(city_id)', { count: 'exact', head: true })
      .not('liked_at', 'is', null)
      .eq('clips.city_id', cityId)
      .eq('clips.status', 'live'),
  );
}

/** What the building screen says while `buildPlan` runs. */
export async function getPlanCounts(tripId: string): Promise<PlanCounts> {
  const [trip, likes] = await Promise.all([getTrip(tripId), readLikes(tripId)]);
  const places = new Set([
    ...likes.flatMap(({ shown }) => shown.map((place) => place.id)),
    ...trip.ideas.flatMap((idea) => idea.place?.id ?? []),
  ]);
  return {
    likedClips: likes.length,
    places: places.size,
    days: trip.startsOn && trip.endsOn ? daysOf(trip.startsOn, trip.endsOn).length : 0,
  };
}

/**
 * Add to trip. `clipId` is the clip the places came from, if there was one. A trip with no dates
 * keeps them in `ideas` until it has a plan. A solo trip that has a plan answers `not-allowed` until
 * the planner can find a time for them (C8).
 */
export async function addPlaces(tripId: string, placeIds: string[], clipId: string | null): Promise<PlanChange> {
  const asked = { trip_id: tripId, place_ids: placeIds, clip_id: clipId ?? undefined };
  if ((await readMembers(tripId)).length > 1) {
    return { kind: 'vote', votes: await readVotes(await ask(supabase.rpc('propose_places', asked))) };
  }
  await ask(supabase.rpc('add_trip_ideas', asked));
  return { kind: 'done', trip: await getTrip(tripId) };
}

/**
 * In a group, the owner or a contributor can drop an idea the group voted for, with no new vote.
 * Throws `not-allowed` for other members.
 */
export async function removeIdea(tripId: string, ideaId: string): Promise<Trip> {
  await ask(supabase.rpc('remove_trip_idea', { idea_id: ideaId }));
  return getTrip(tripId);
}

/** Lasts seven days. */
export async function createInvite(tripId: string): Promise<Invite> {
  const [invite] = await ask(supabase.rpc('create_trip_invite', { trip_id: tripId }));
  return { url: linkTo('invite', invite.token), expiresAt: invite.expires_at };
}

/**
 * What the invite card shows before joining. Throws `expired`, or `not-found` for a link that was
 * cancelled. Only `joinTrip` finds out that a trip is full.
 */
export async function getInvite(token: string): Promise<InvitePreview> {
  const [invite] = await ask(supabase.rpc('get_trip_invite', { token }));
  const destination = await ask(supabase.from('cities').select(CITY).eq('id', invite.city_id).single());
  return {
    tripName: invite.trip_name,
    destination: toCity(destination),
    invitedBy: invite.invited_by
      ? toPerson({
          id: invite.invited_by,
          name: invite.inviter_name,
          username: invite.inviter_username,
          photo_path: invite.inviter_photo_path,
        })
      : null,
    memberCount: invite.member_count,
    startsOn: invite.starts_on,
    endsOn: invite.ends_on,
  };
}

/** Throws `trip-full` as well as what `getInvite` does. */
export async function joinTrip(token: string): Promise<Trip> {
  return getTrip(await ask(supabase.rpc('join_trip', { token })));
}

/** Newest first. */
export async function getWantToGo(): Promise<WantToGo[]> {
  const rows = await ask(supabase.from('want_to').select(WANT).order('created_at', { ascending: false }));
  return rows.flatMap((row) => toWantToGo(row) ?? []);
}

/** Something already in the list stays as it was. */
export async function addWantToGo(what: CityOrPlace, why: NewWantToGoReason): Promise<WantToGo> {
  const [column, id] = what.kind === 'city' ? (['city_id', what.city.id] as const) : (['place_id', what.place.id] as const);
  const row = {
    city_id: what.kind === 'city' ? what.city.id : null,
    place_id: what.kind === 'place' ? what.place.id : null,
    user_id: await myId(),
    reason: why.kind,
    clip_id: why.kind === 'clip' ? why.clipId : null,
    friend_id: why.kind === 'friend' ? why.friendId : null,
  };
  await ask(supabase.from('want_to').upsert(row, { onConflict: `user_id,${column}`, ignoreDuplicates: true }));
  const saved = toWantToGo(await ask(supabase.from('want_to').select(WANT).eq(column, id).single()));
  if (!saved) throw new DataError('not-found');
  return saved;
}

export async function removeWantToGo(wantToGoId: string): Promise<void> {
  await ask(supabase.from('want_to').delete().eq('id', wantToGoId));
}

// ---------- Waiting for the planner (C8) ----------

/**
 * Takes up to 25 seconds. Throws `not-allowed` until the user has agreed to AI planning. Until the
 * planner exists every trip gets the same sample plan, and it is not saved: reading the trip again
 * shows none.
 */
export async function buildPlan(tripId: string): Promise<Trip> {
  const me = await myId();
  const { allows_ai_planning: isAllowed } = await ask(
    supabase.from('users').select('allows_ai_planning').eq('id', me).single(),
  );
  if (isAllowed !== true) throw new DataError('not-allowed');
  return { ...(await getTrip(tripId)), phase: 'planned', plan: samplePlan };
}

/** Free for any member, with no vote. Throws `does-not-fit` when the new time breaks the plan. */
export async function moveStop(tripId: string, stopId: string, day: Day, startsAt: ClockTime): Promise<Trip> {
  throw new DataError('failed', 'Moving a stop waits for the planner');
}

/** A group votes on it. On a solo trip it waits for the planner, which has to check the rest of the day. */
export async function removeStop(tripId: string, stopId: string): Promise<PlanChange> {
  if ((await readMembers(tripId)).length < 2) {
    throw new DataError('failed', 'Removing a stop waits for the planner');
  }
  const voteId = await ask(supabase.rpc('propose_removal', { trip_item_id: stopId }));
  return { kind: 'vote', votes: await readVotes([voteId]) };
}

// ---------- Trips ----------

const SUMMARY = `id, name, starts_on, ends_on, plan_checked_at, city:cities!trips_city_id_fkey(${CITY}), members:trip_members(user_id, joined_at, is_contributor, vote_notifications, keep_offline, person:people!trip_members_user_id_fkey(${PERSON})), polls:trip_polls(id), ideas:trip_ideas(id)` as const;

type SummaryRow = {
  id: string;
  name: string;
  starts_on: Day | null;
  ends_on: Day | null;
  plan_checked_at: string | null;
  city: Parameters<typeof toCity>[0];
  members: { person: Parameters<typeof toPerson>[0] }[];
  /** Only the open ones. */
  polls: { id: string }[];
  ideas: { id: string }[];
};

function toSummary(row: SummaryRow): TripSummary {
  return {
    id: row.id,
    name: row.name,
    destination: toCity(row.city),
    startsOn: row.starts_on,
    endsOn: row.ends_on,
    phase: phaseOf(row),
    members: row.members.map(({ person }) => toPerson(person)),
    openVotes: row.polls.length,
    ideaCount: row.ideas.length,
  };
}

function phaseOf(row: SummaryRow): TripPhase {
  const now = today();
  if (row.ends_on !== null && row.ends_on < now) return 'ended';
  if (row.starts_on !== null && row.starts_on <= now) return 'under-way';
  return row.plan_checked_at === null ? 'forming' : 'planned';
}

async function changeMember(
  tripId: string,
  personId: string,
  changes: { is_contributor?: boolean; vote_notifications?: boolean; keep_offline?: boolean },
): Promise<void> {
  await ask(
    supabase
      .from('trip_members')
      .update(changes)
      .eq('trip_id', tripId)
      .eq('user_id', personId)
      .select('user_id')
      .single(),
  );
}

/** In the order they joined. */
async function readMembers(tripId: string): Promise<Person[]> {
  const rows = await ask(
    supabase
      .from('trip_members')
      .select(`person:people!trip_members_user_id_fkey(${PERSON})`)
      .eq('trip_id', tripId)
      .order('joined_at')
      .order('user_id'),
  );
  if (rows.length === 0) throw new DataError('not-found');
  return rows.map(({ person }) => toPerson(person));
}

/** The clips of its city that people on the trip liked, most liked first, and the places in each. */
async function readLikes(tripId: string): Promise<{ clip: ClipCredit; userIds: string[]; shown: Place[] }[]> {
  const likes = await ask(supabase.rpc('get_trip_likes', { trip_id: tripId }));
  const userIds = new Map<string, string[]>();
  for (const { clip_id: clipId, user_id: userId } of likes) {
    userIds.set(clipId, [...(userIds.get(clipId) ?? []), userId]);
  }
  const ids = [...userIds.keys()];
  // A long list of IDs doesn't fit in one web address.
  const parts = Array.from({ length: Math.ceil(ids.length / 100) }, (_, index) => ids.slice(index * 100, (index + 1) * 100));
  const clips = await Promise.all(
    parts.map((part) =>
      ask(supabase.from('clips').select(`${CREDIT}, shown:clip_places(place:places(${PLACE}))`).in('id', part)),
    ),
  );
  const byId = new Map(clips.flat().map((clip) => [clip.id, clip]));
  return ids.flatMap((id) => {
    const clip = byId.get(id);
    const credit = toCredit(clip ?? null);
    if (!clip || !credit) return [];
    const shown = clip.shown.flatMap(({ place }) => toPlaceOr18Plus(place) ?? []);
    return [{ clip: credit, userIds: userIds.get(id) ?? [], shown }];
  });
}

/** Someone's own daily budget times the days, the starting number for a trip they create. */
/** A trip that gets its first dates gets the usual budget too, as one made with dates does. Undefined leaves it alone. */
async function firstBudget(tripId: string, dates: TripDates): Promise<Money | undefined> {
  const now = await ask(supabase.from('trips').select('starts_on, budget_amount').eq('id', tripId).single());
  if (now.starts_on !== null || now.budget_amount !== null) return undefined;
  return (await usualBudget(dates)) ?? undefined;
}

async function usualBudget(dates: TripDates | null): Promise<Money | null> {
  if (!dates) return null;
  const mine = await ask(
    supabase.from('users').select('daily_budget_amount, daily_budget_currency').eq('id', await myId()).single(),
  );
  const daily = toMoney(mine.daily_budget_amount, mine.daily_budget_currency);
  const days = daysOf(dates.startsOn, dates.endsOn).length;
  return daily && { ...daily, amount: Math.min(daily.amount * days, HIGHEST_TRIP_BUDGET) };
}

/** The places of the clip or the Want to go entry it was started from, for the trip's ideas. */
async function placesToStartFrom({ startedFrom, cityId }: NewTrip): Promise<string[]> {
  if (!startedFrom) return [];
  if (startedFrom.kind === 'clip') {
    const rows = await ask(
      supabase
        .from('clip_places')
        .select('place_id, places!inner(city_id)')
        .eq('clip_id', startedFrom.clipId)
        .eq('places.city_id', cityId)
        .eq('places.is_closed', false),
    );
    return rows.map((row) => row.place_id);
  }
  const rows = await ask(
    supabase
      .from('want_to')
      .select('place_id, places!inner(city_id)')
      .eq('id', startedFrom.wantToGoId)
      .eq('places.city_id', cityId)
      .eq('places.is_closed', false),
  );
  return rows.flatMap((row) => row.place_id ?? []);
}

// ---------- Plans ----------

async function readPlan(
  trip: TripSummary,
  checkedAt: string,
  likes: { clip_id: string; user_id: string }[],
): Promise<Plan> {
  const [items, legs] = await Promise.all([
    ask(
      supabase
        .from('trip_items')
        .select(
          `id, day, starts_at, ends_at, travel_mode, travel_minutes, travel_meters, travel_line, cost_amount, cost_currency, cost_checked_on, reason, place:places(${PLACE}), clip:clips(${CREDIT}), poll:trip_polls!trip_items_poll_id_fkey(closed_at, answers:poll_votes(answer))`,
        )
        .eq('trip_id', trip.id)
        .order('starts_at'),
    ),
    ask(
      supabase
        .from('trip_legs')
        .select(
          `id, mode, day, departs_at, arrives_at, service_name, from_stop, to_stop, stop_count, distance_meters, line, fare_amount, fare_currency, fare_checked_on, from:cities!trip_legs_from_city_id_fkey(${CITY}), to:cities!trip_legs_to_city_id_fkey(${CITY})`,
        )
        .eq('trip_id', trip.id)
        .order('position'),
    ),
  ]);

  const stops = items.map((item): Stop & { day: Day } => {
    const place = toPlaceOr18Plus(item.place);
    const clip = toCredit(item.clip);
    const likedBy = new Set(likes.filter((like) => like.clip_id === clip?.clipId).map((like) => like.user_id));
    const answers = item.poll?.answers ?? [];
    return {
      id: item.id,
      day: item.day,
      place,
      startsAt: toClock(item.starts_at),
      endsAt: toClock(item.ends_at),
      travel:
        item.travel_mode === null || item.travel_minutes === null
          ? null
          : {
              mode: item.travel_mode,
              minutes: item.travel_minutes,
              distanceMeters: item.travel_meters,
              routeLine: item.travel_line,
            },
      cost: toPrice(item.cost_amount, item.cost_currency, item.cost_checked_on),
      hoursNotConfirmed: place !== null && place.hours === null,
      why: {
        // The reason can name the place, so a reader who may not see one gets neither.
        text: place ? item.reason : '',
        clip,
        likedBy: trip.members.filter((person) => likedBy.has(person.id)),
        vote: item.poll?.closed_at
          ? {
              yes: answers.filter(({ answer }) => answer === 'yes').length,
              no: answers.filter(({ answer }) => answer === 'no').length,
              closedAt: item.poll.closed_at,
            }
          : null,
      },
    };
  });

  const days = trip.startsOn && trip.endsOn ? daysOf(trip.startsOn, trip.endsOn) : [];
  return {
    checkedAt,
    journey: legs.map(
      (leg): JourneyLeg => ({
        id: leg.id,
        mode: leg.mode,
        from: leg.from ? { kind: 'city', city: toCity(leg.from) } : { kind: 'home' },
        to: leg.to ? { kind: 'city', city: toCity(leg.to) } : { kind: 'home' },
        day: leg.day,
        departsAt: toClock(leg.departs_at),
        arrivesAt: toClock(leg.arrives_at),
        serviceName: leg.service_name,
        fromStop: leg.from_stop,
        toStop: leg.to_stop,
        stopCount: leg.stop_count,
        distanceMeters: leg.distance_meters,
        routeLine: leg.line,
        fare: toPrice(leg.fare_amount, leg.fare_currency, leg.fare_checked_on),
      }),
    ),
    days: days.map((day) => {
      const ofDay = stops.filter((stop) => stop.day === day);
      return { day, stops: ofDay.map(({ day: _, ...stop }) => stop), cost: addPrices(ofDay.map((stop) => stop.cost)) };
    }),
  };
}

/** Null when nothing has a price, or when they are in different currencies. As old as the oldest. */
function addPrices(prices: (Price | null)[]): Price | null {
  const known = prices.filter((price) => price !== null);
  if (known.length === 0 || known.some((price) => price.currency !== known[0].currency)) return null;
  return {
    amount: known.reduce((sum, price) => sum + price.amount, 0),
    currency: known[0].currency,
    checkedOn: known.map((price) => price.checkedOn).sort()[0],
  };
}

/** "09:30:00" in the database. */
function toClock(time: string): ClockTime {
  return time.slice(0, 5);
}

// ---------- Want to go ----------

const WANT = `id, reason, created_at, city:cities(${CITY}), place:places(${PLACE}), clip:clips(${CREDIT}), friend:people!want_to_friend_id_fkey(${PERSON})` as const;

type WantRow = {
  id: string;
  reason: 'clip' | 'search' | 'friend';
  created_at: string;
  city: Parameters<typeof toCity>[0] | null;
  place: Parameters<typeof toPlace>[0] | null;
  clip: Parameters<typeof toCredit>[0];
  friend: Parameters<typeof toPersonOrNull>[0];
};

/** Null for a nightlife place when the reader is under 18. */
function toWantToGo(row: WantRow): WantToGo | null {
  const what: CityOrPlace | null = row.city
    ? { kind: 'city', city: toCity(row.city) }
    : row.place && { kind: 'place', place: toPlace(row.place) };
  return what && { id: row.id, what, why: toReason(row), addedAt: row.created_at };
}

function toReason(row: WantRow): WantToGoReason {
  if (row.reason === 'friend') return { kind: 'friend', friend: toPersonOrNull(row.friend) };
  const clip = toCredit(row.clip);
  // With its clip gone there is nothing to open, so it reads like something they searched for.
  return clip ? { kind: 'clip', clip } : { kind: 'search' };
}
