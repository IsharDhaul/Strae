// Been: the user's own order of countries, cities and trips, and the boards. The phone asks the
// this-or-that questions, because it already has the list, then the database saves where the new one
// belongs and works out every score.

import { ask, myId } from '../request';
import { CITY, toBoardRow, toCity } from '../rows';
import {
  DataError,
  type Been,
  type Board,
  type BoardAudience,
  type BoardMeasure,
  type City,
  type ComparisonAnswer,
  type PastTrip,
  type Ranked,
  type RankKind,
  type RankStep,
  type RankSubject,
  type Reaction,
} from '../shapes';
import { supabase } from '../supabase';
import { getPastTrips } from './globe';

export async function getBeen(kind: RankKind): Promise<Been> {
  const [rows, subjects] = await Promise.all([
    ask(
      supabase
        .from('rankings')
        .select('id, country_code, city_id, past_trip_id, reaction, position, score')
        .eq('kind', kind)
        .order('position'),
    ),
    subjectsOf(kind),
  ]);
  const ranked = rows.flatMap((row): Ranked[] => {
    const key = `${kind}-${row.city_id ?? row.country_code ?? row.past_trip_id}`;
    const subject = subjects.find((other) => keyOf(other) === key);
    return subject ? [{ id: row.id, subject, reaction: row.reaction, position: row.position, score: row.score }] : [];
  });
  const done = new Set(ranked.map((item) => keyOf(item.subject)));
  return { ranked, notRanked: subjects.filter((subject) => !done.has(keyOf(subject))) };
}

/** The first step. Comes straight back `done` when there is nothing alike to compare it with. */
export async function startRanking(subject: RankSubject, reaction: Reaction): Promise<RankStep> {
  const { ranked } = await getBeen(subject.kind);
  const others = ranked.filter((item) => item.reaction === reaction && keyOf(item.subject) !== keyOf(subject));
  started += 1;
  return nextStep(`ranking-${started}`, { subject, reaction, others, low: 0, high: others.length, asked: 0, answers: [] });
}

/** Two to four of these. `skip` and `too-close` settle it where it stands. */
export async function answerComparison(rankingId: string, answer: ComparisonAnswer): Promise<RankStep> {
  const ranking = openRankings.get(rankingId);
  if (!ranking) throw new DataError('not-found');
  const middle = middleOf(ranking);
  const next = { ...ranking, asked: ranking.asked + 1 };
  if (answer === 'new-one') next.high = middle;
  else if (answer === 'other-one') next.low = middle + 1;
  else next.low = next.high = middle + 1;
  if (answer !== 'skip') {
    next.answers = [...ranking.answers, { ranking_id: ranking.others[middle].id, answer }];
  }
  return nextStep(rankingId, next);
}

/** Dragging a row to overrule its position. Returns the whole new order. */
export async function moveRanked(rankedId: string, position: number): Promise<Ranked[]> {
  await ask(supabase.rpc('move_ranking', { ranking_id: rankedId, place: position }));
  const { kind } = await ask(supabase.from('rankings').select('kind').eq('id', rankedId).single());
  return (await getBeen(kind)).ranked;
}

export async function getBoard(
  measure: BoardMeasure,
  audience: BoardAudience,
  cursor: string | null = null,
): Promise<Board> {
  if (audience === 'everyone') {
    const me = await ask(supabase.from('users').select('birth_date').eq('id', await myId()).single());
    const opensOn = eighteenthBirthday(me.birth_date);
    if (opensOn > new Date().toISOString().slice(0, 10)) return { kind: 'locked', opensOn };
  }
  const after = Number(cursor ?? 0);
  const rows = await ask(supabase.rpc('get_board', { measure, audience, after }));
  const mine = rows.find((row) => row.is_me);
  // The user's own row comes along with every page, wherever it stands.
  const page = rows.filter((row) => row.line > after && row.line <= after + BOARD_PAGE);
  const last = page[page.length - 1];
  const peopleCount = rows[0]?.people_count ?? 0;
  return {
    kind: 'open',
    rows: {
      items: page.map(toBoardRow),
      nextCursor: last && last.line < last.people_count ? String(last.line) : null,
    },
    me: mine ? toBoardRow(mine) : null,
    peopleCount,
    aheadOfPercent: mine && peopleCount > 1 ? Math.round((mine.behind / (peopleCount - 1)) * 100) : null,
  };
}

// ---------- Ranking ----------

type OpenRanking = {
  subject: RankSubject;
  reaction: Reaction;
  others: Ranked[];
  /** The new one belongs somewhere from `low` to `high`. */
  low: number;
  high: number;
  asked: number;
  answers: { ranking_id: string; answer: ComparisonAnswer }[];
};

const MOST_QUESTIONS = 4;
/** How many rows `get_board` sends at a time. */
const BOARD_PAGE = 50;
/** Kept only while the questions are being asked. */
const openRankings = new Map<string, OpenRanking>();
let started = 0;

async function nextStep(rankingId: string, ranking: OpenRanking): Promise<RankStep> {
  const { subject, reaction, others, low, high, asked, answers } = ranking;
  if (low < high && asked < MOST_QUESTIONS) {
    openRankings.set(rankingId, ranking);
    return { kind: 'compare', rankingId, with: others[middleOf(ranking)], question: asked + 1, atMost: MOST_QUESTIONS };
  }
  // Out of questions with room left, it goes in the middle of what is left.
  const place = middleOf(ranking) + 1;
  const savedId = await ask(
    supabase.rpc('save_ranking', {
      reaction,
      place,
      answers,
      ...(subject.kind === 'city' && { city_id: subject.city.id }),
      ...(subject.kind === 'country' && { country_code: subject.countryCode }),
      ...(subject.kind === 'trip' && { past_trip_id: subject.pastTripId }),
    }),
  );
  // Only now, so a lost connection leaves the last question open to answer again.
  openRankings.delete(rankingId);
  const result = (await getBeen(subject.kind)).ranked.find((item) => item.id === savedId);
  if (!result) throw new DataError('not-found');
  return { kind: 'done', result };
}

function middleOf({ low, high }: OpenRanking): number {
  return Math.floor((low + high) / 2);
}

/** Everything of one kind the user has been to. */
async function subjectsOf(kind: RankKind): Promise<RankSubject[]> {
  const trips = await getPastTrips();
  if (kind === 'trip') {
    return trips.map((trip) => ({ kind, pastTripId: trip.id, name: trip.name, photo: trip.stops[0]?.city.photo ?? null }));
  }
  // Cities the app was opened in belong to no past trip.
  const others = await ask(supabase.from('visits').select(`city:cities(${CITY})`).is('past_trip_id', null));
  const cities = [...trips.flatMap((trip) => trip.stops.map((stop) => stop.city)), ...others.map(({ city }) => toCity(city))];
  const byId = new Map(cities.map((city) => [city.id, city]));
  if (kind === 'city') return [...byId.values()].map((city) => ({ kind, city }));

  const byCountry = new Map<string, City[]>();
  for (const city of byId.values()) {
    byCountry.set(city.countryCode, [...(byCountry.get(city.countryCode) ?? []), city]);
  }
  return [...byCountry].map(([countryCode, visited]) => ({
    kind,
    countryCode,
    country: visited[0].country,
    // An agent and a person pick these later (C12).
    photo: null,
    cityCount: visited.length,
    years: yearsIn(trips, countryCode),
  }));
}

/** Newest first. */
export function yearsIn(trips: PastTrip[], countryCode: string): number[] {
  const years = trips
    .filter((trip) => trip.stops.some((stop) => stop.city.countryCode === countryCode))
    .flatMap((trip) => (trip.month === null ? [] : Number(trip.month.slice(0, 4))));
  return [...new Set(years)].sort((a, b) => b - a);
}

function keyOf(subject: RankSubject): string {
  if (subject.kind === 'city') return `city-${subject.city.id}`;
  return subject.kind === 'country' ? `country-${subject.countryCode}` : `trip-${subject.pastTripId}`;
}

function eighteenthBirthday(birthDate: string): string {
  const monthAndDay = birthDate.slice(4);
  // No year 18 after a leap year is one, and the database counts from 1 March then.
  return `${Number(birthDate.slice(0, 4)) + 18}${monthAndDay === '-02-29' ? '-03-01' : monthAndDay}`;
}
