// Search and place pages. Cities and countries are found on the phone, in src/lib/cities/names.ts, because
// the database doesn't know how big a city is. It finds the sights, people and clips, and fills in each
// city's region and photo. The home step needs only names.ts.

import { closestName, findByName, type NameMatch } from '../cities/names';
import { readClips } from '../clips';
import { linkTo } from '../links';
import { ask, askCount, myId } from '../request';
import { CITY, PERSON, PLACE, toCity, toPerson, toPlace } from '../rows';
import type { City, CityOrPlace, PageSubject, PlacePage, SearchResults, SearchStart } from '../shapes';
import { supabase } from '../supabase';
import { getPastTrips } from './globe';
import { yearsIn } from './rankings';

/** `cityId` keeps places and clips to one city: "Search Venice". People, cities and countries are left out then. */
export async function search(text: string, cityId: number | null = null): Promise<SearchResults> {
  const inside = { query: text, in_city: cityId ?? undefined };
  const [found, people, clipIds] = await Promise.all([
    ask(supabase.rpc('search_places', inside)),
    cityId === null ? ask(supabase.rpc('search_people', { query: text })) : [],
    ask(supabase.rpc('search_clips', inside)),
  ]);
  const named = cityId === null ? findByName(text) : [];
  const [sights, cities, clips, scores] = await Promise.all([
    // A city the database found is one the phone has already ranked, or left out on purpose.
    readSubjects(found.filter((row) => row.place_id !== null)),
    readCities([
      ...people.map((person) => person.city_id),
      ...named.map((match) => (match.kind === 'city' ? match.city.id : null)),
    ]),
    readClips(clipIds),
    readMyScores(),
  ]);
  const places = withSights(named, sights).map((what): PageSubject => {
    const city = what.kind === 'city' ? cities.get(what.city.id) : undefined;
    return city ? { kind: 'city', city } : what;
  });
  const isMiss = cityId === null && places.length + people.length + clips.length === 0;
  return {
    places: places.map((what) => ({ what, myScore: what.kind === 'place' ? null : (scores.get(idIn(what)) ?? null) })),
    people: people.map((row) => ({
      person: toPerson(row),
      clipCount: row.clip_count,
      livesIn: cities.get(row.city_id) ?? null,
    })),
    clips,
    didYouMean: isMiss ? await suggestSpelling(text) : null,
  };
}

/**
 * The cities and countries of a search, at once and with no connection. `search` gives the same ones in the
 * same order, with each city's region and photo, which the phone doesn't have.
 */
export function searchOnPhone(text: string): PageSubject[] {
  return withSights(findByName(text), []);
}

/** What Search shows before anything is typed. */
export async function getSearchStart(): Promise<SearchStart> {
  const [saved, friends, visits] = await Promise.all([
    ask(supabase.rpc('get_saved_this_week')),
    readFriendScores(),
    ask(supabase.from('visits').select('city_id')),
  ]);
  const beenTo = new Set(visits.map((visit) => visit.city_id));
  // Each city once, by the friend who liked it most.
  const best = new Map<number, (typeof friends)[number]>();
  for (const row of friends) {
    if (row.city_id !== null && row.reaction === 'loved' && !beenTo.has(row.city_id) && !best.has(row.city_id)) {
      best.set(row.city_id, row);
    }
  }
  const [subjects, cities] = await Promise.all([
    readSubjects(saved),
    readCities([...best.keys()].slice(0, MOST_SUGGESTIONS)),
  ]);
  const people = new Map<string | number, number>(saved.map((row) => [row.place_id ?? row.city_id, row.people]));
  return {
    savedThisWeek: subjects.map((what) => ({
      what,
      peopleCount: people.get(what.kind === 'city' ? what.city.id : what.place.id) ?? 0,
    })),
    suggestions: [...cities.values()].flatMap((city) => {
      const row = best.get(city.id);
      return row ? [{ what: { kind: 'city', city }, why: `${row.person.name} gave it ${row.score.toFixed(1)}` }] : [];
    }),
  };
}

/**
 * The city, country or place behind an ID, for a page opened from a link. Nightlife is `not-found` for
 * someone under 18, because the database leaves the row out.
 */
export async function getPageSubject(kind: PageSubject['kind'], id: string): Promise<PageSubject> {
  switch (kind) {
    case 'place':
      return { kind, place: toPlace(await ask(supabase.from('places').select(PLACE).eq('id', id).single())) };
    case 'city':
      return { kind, city: toCity(await ask(supabase.from('cities').select(CITY).eq('id', Number(id)).single())) };
    case 'country': {
      const row = await ask(
        supabase.from('cities').select('country_code, country').eq('country_code', id.toUpperCase()).limit(1).single(),
      );
      return { kind, countryCode: row.country_code, country: row.country };
    }
  }
}

/** The page's clips come from `getFeed` in feed.ts, with this city, country or place as the source. */
export async function getPlacePage(what: PageSubject): Promise<PlacePage> {
  const [scores, wants, friends, savedCount, clipCount, myVisits] = await Promise.all([
    what.kind === 'place' ? [] : ask(supabase.from('rankings').select('score').match(idOf(what))),
    what.kind === 'country' ? [] : ask(supabase.from('want_to').select('id').match(idOf(what))),
    // Only cities, countries and trips are ranked.
    what.kind === 'place' ? [] : readFriendScores(idOf(what)),
    ask(supabase.rpc('get_saved_count', idOf(what))),
    countClips(what),
    what.kind === 'country' ? readMyVisits(what.countryCode) : null,
  ]);
  return {
    what,
    // A country's photo is picked by a person later (C12).
    photo: what.kind === 'country' ? null : what.kind === 'city' ? what.city.photo : what.place.photo,
    // Researched and approved city by city (C12).
    bestMonths: null,
    myScore: scores[0]?.score ?? null,
    wantToGoId: wants[0]?.id ?? null,
    myVisits,
    friends: friends.map(({ person, reaction, score }) => ({ person, reaction, score })),
    savedCount,
    clipCount,
  };
}

/** The link behind Share on a city's, country's or place's page. */
export async function getPlaceLink(what: PageSubject): Promise<{ url: string }> {
  const id =
    what.kind === 'city' ? String(what.city.id) : what.kind === 'place' ? what.place.id : what.countryCode;
  return { url: linkTo(what.kind, id) };
}

// ---------- Helpers ----------

const MOST_SUGGESTIONS = 5;

/** In the order they came. The database sends either ID as empty when it is the other kind. */
async function readSubjects(found: { city_id: number | null; place_id: string | null }[]): Promise<CityOrPlace[]> {
  const placeIds = found.flatMap((row) => row.place_id ?? []);
  const [cities, places] = await Promise.all([
    readCities(found.map((row) => (row.place_id === null ? row.city_id : null))),
    placeIds.length === 0 ? [] : ask(supabase.from('places').select(PLACE).in('id', placeIds)),
  ]);
  const placesById = new Map(places.map((row) => [row.id, toPlace(row)]));
  return found.flatMap((row): CityOrPlace[] => {
    if (row.place_id !== null) {
      const place = placesById.get(row.place_id);
      return place ? [{ kind: 'place', place }] : [];
    }
    const city = row.city_id === null ? undefined : cities.get(row.city_id);
    return city ? [{ kind: 'city', city }] : [];
  });
}

async function readCities(ids: (number | null)[]): Promise<Map<number, City>> {
  const wanted = [...new Set(ids.filter((id) => id !== null))];
  if (wanted.length === 0) return new Map();
  const rows = new Map(
    (await ask(supabase.from('cities').select(CITY).in('id', wanted))).map((row) => [row.id, toCity(row)]),
  );
  return new Map(wanted.flatMap((id) => (rows.has(id) ? [[id, rows.get(id)!] as const] : [])));
}

/** Sights go under the well-known cities and above the small towns. */
function withSights(named: NameMatch[], sights: CityOrPlace[]): PageSubject[] {
  const toSubject = (match: NameMatch): PageSubject =>
    match.kind === 'country' ? match : { kind: 'city', city: { ...match.city, region: null, photo: null } };
  const isTown = (match: NameMatch) => match.kind === 'city' && !match.isWellKnown;
  return [
    ...named.filter((match) => !isTown(match)).map(toSubject),
    ...sights,
    ...named.filter(isTown).map(toSubject),
  ];
}

const idIn = (what: Exclude<PageSubject, { kind: 'place' }>) =>
  what.kind === 'city' ? what.city.id : what.countryCode;

/** By city ID or country code. */
async function readMyScores(): Promise<Map<number | string | null, number>> {
  const rows = await ask(
    supabase.from('rankings').select('city_id, country_code, score').in('kind', ['city', 'country']),
  );
  return new Map(rows.map((row) => [row.city_id ?? row.country_code, row.score]));
}

/**
 * Highest first. Only friends: people who show their globe to everyone are readable too, but nobody
 * here has a link to them.
 */
async function readFriendScores(about: { city_id?: number; country_code?: string } = {}) {
  const me = await myId();
  const friendships = await ask(
    supabase
      .from('friendships')
      .select(
        `requester:people!friendships_requester_id_fkey(${PERSON}), addressee:people!friendships_addressee_id_fkey(${PERSON})`,
      )
      .eq('status', 'accepted'),
  );
  const friends = new Map(
    friendships
      .flatMap(({ requester, addressee }) => [requester, addressee])
      .flatMap((row) => (row && row.id !== me ? [[row.id, toPerson(row)] as const] : [])),
  );
  if (friends.size === 0) return [];
  const rows = await ask(
    supabase
      .from('shared_rankings')
      .select('user_id, city_id, country_code, reaction, score')
      .in('user_id', [...friends.keys()])
      .match(about)
      .order('score', { ascending: false }),
  );
  return rows.flatMap((row) => {
    const person = friends.get(row.user_id);
    // A view may say null for any column. These never are.
    if (!person || row.reaction === null || row.score === null) return [];
    return [{ person, city_id: row.city_id, country_code: row.country_code, reaction: row.reaction, score: row.score }];
  });
}

/** Null when nothing is close. A miss is counted, without who searched. */
async function suggestSpelling(text: string): Promise<string | null> {
  // Asked even when the phone has an answer, because asking is what counts the miss.
  const suggested = await ask(supabase.rpc('search_missed', { query: text }));
  return closestName(text) ?? suggested;
}

function idOf(what: PageSubject) {
  if (what.kind === 'city') return { city_id: what.city.id };
  return what.kind === 'place' ? { place_id: what.place.id } : { country_code: what.countryCode };
}

function countClips(what: PageSubject): Promise<number> {
  const count = { count: 'exact', head: true } as const;
  if (what.kind === 'city') {
    return askCount(supabase.from('clips').select('id', count).eq('status', 'live').eq('city_id', what.city.id));
  }
  if (what.kind === 'place') {
    return askCount(
      supabase.from('clips').select('id, clip_places!inner(place_id)', count).eq('status', 'live').eq('clip_places.place_id', what.place.id),
    );
  }
  return askCount(
    supabase.from('clips').select('id, cities!inner(country_code)', count).eq('status', 'live').eq('cities.country_code', what.countryCode),
  );
}

async function readMyVisits(countryCode: string): Promise<{ cities: City[]; years: number[] }> {
  const [trips, visits] = await Promise.all([
    getPastTrips(),
    ask(supabase.from('visits').select(`city:cities!inner(${CITY})`).eq('city.country_code', countryCode)),
  ]);
  const cities = new Map(visits.map(({ city }) => [city.id, toCity(city)]));
  return { cities: [...cities.values()], years: yearsIn(trips, countryCode) };
}
