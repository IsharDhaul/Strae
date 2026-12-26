// Been: the user's own order of countries, cities and trips, and the boards. Sample data until
// B7 makes it real.

import type {
  Been,
  Board,
  BoardAudience,
  BoardMeasure,
  ComparisonAnswer,
  Ranked,
  RankKind,
  RankStep,
  RankSubject,
  Reaction,
} from '../shapes';
import { ana, ben, cleo, dev, me } from '../sample/people';
import { currentAccount, state } from '../sample/state';
import { found, newId, onePage, respond, samplePhoto } from '../sample/tools';
import { visitsIn } from '../sample/visits';

export async function getBeen(kind: RankKind): Promise<Been> {
  const ranked = rankedOf(kind);
  const done = new Set(ranked.map((item) => keyOf(item.subject)));
  return respond({ ranked, notRanked: subjectsOf(kind).filter((subject) => !done.has(keyOf(subject))) });
}

/** The first step. Comes straight back `done` when there is nothing alike to compare it with. */
export async function startRanking(subject: RankSubject, reaction: Reaction): Promise<RankStep> {
  const rankingId = newId('ranking');
  const others = rankedOf(subject.kind).filter(
    (item) => item.reaction === reaction && keyOf(item.subject) !== keyOf(subject),
  );
  const ranking: OpenRanking = { subject, reaction, others, low: 0, high: others.length, asked: 0 };
  openRankings.set(rankingId, ranking);
  return respond(nextStep(rankingId, ranking));
}

/** Two to four of these. `skip` and `too-close` settle it where it stands. */
export async function answerComparison(rankingId: string, answer: ComparisonAnswer): Promise<RankStep> {
  const ranking = found(openRankings.get(rankingId));
  const middle = Math.floor((ranking.low + ranking.high) / 2);
  const next = { ...ranking, asked: ranking.asked + 1 };
  if (answer === 'new-one') next.high = middle;
  else if (answer === 'other-one') next.low = middle + 1;
  else next.low = next.high = middle + 1;
  openRankings.set(rankingId, next);
  return respond(nextStep(rankingId, next));
}

/** Dragging a row to overrule its position. Returns the whole new order. */
export async function moveRanked(rankedId: string, position: number): Promise<Ranked[]> {
  const moved = found(state.ranked.find((item) => item.id === rankedId));
  const list = rankedOf(moved.subject.kind).filter((item) => item.id !== rankedId);
  // It takes the reaction of the row it lands beside, so the scores still run in order.
  const neighbor = list[position - 1] ?? list[list.length - 1];
  list.splice(position - 1, 0, { ...moved, reaction: neighbor?.reaction ?? moved.reaction });
  return respond(saveOrder(moved.subject.kind, list));
}

export async function getBoard(
  measure: BoardMeasure,
  audience: BoardAudience,
  cursor: string | null = null,
): Promise<Board> {
  const account = currentAccount();
  if (audience === 'everyone' && account.isUnder18) {
    const [year, ...rest] = account.birthDate.split('-');
    return respond({ kind: 'locked', opensOn: [Number(year) + 18, ...rest].join('-') });
  }
  const values = { cities: 8, countries: 6, 'days-away': 42, flights: 11 };
  const others = audience === 'friends' ? [ana, ben, cleo] : [ana, dev, cleo];
  const people = [others[0], me, others[1], others[2]].filter((person) => !state.hiddenFromBoards.includes(person.id));
  const rows = people.map((person, index) => ({ position: index + 1, person, value: values[measure] - index, countries: 6 - index, daysAway: 42 - index }));
  // The Everyone board holds only people who chose to be on it.
  const isListed = audience === 'friends' || account.visibility === 'everyone';
  const shown = rows.filter((row) => isListed || row.person !== me).map((row, index) => ({ ...row, position: index + 1 }));
  const mine = shown.find((row) => row.person === me) ?? null;
  const behind = mine ? shown.length - mine.position : 0;
  return respond({
    kind: 'open',
    rows: onePage(shown),
    me: mine,
    peopleCount: shown.length,
    aheadOfPercent: mine && shown.length > 1 ? Math.round((behind / (shown.length - 1)) * 100) : null,
  });
}

type OpenRanking = {
  subject: RankSubject;
  reaction: Reaction;
  others: Ranked[];
  /** The new one belongs somewhere from `low` to `high`. */
  low: number;
  high: number;
  asked: number;
};

const MOST_QUESTIONS = 4;
const openRankings = new Map<string, OpenRanking>();
const reactionOrder: Reaction[] = ['loved', 'fine', 'not-for-me'];
/** Lowest and highest score for each reaction (PRD section 6.4). */
const scoreRange: Record<Reaction, [number, number]> = { loved: [6.7, 10], fine: [3.4, 6.6], 'not-for-me': [0, 3.3] };

function nextStep(rankingId: string, ranking: OpenRanking): RankStep {
  const { subject, reaction, others, low, high, asked } = ranking;
  if (low < high && asked < MOST_QUESTIONS) {
    return { kind: 'compare', rankingId, with: others[Math.floor((low + high) / 2)], question: asked + 1, atMost: MOST_QUESTIONS };
  }
  openRankings.delete(rankingId);
  const item: Ranked = { id: newId('ranked'), subject, reaction, position: 0, score: 0 };
  const list = rankedOf(subject.kind).filter((old) => keyOf(old.subject) !== keyOf(subject));
  const sameReaction = [...others.slice(0, low), item, ...others.slice(low)];
  const ordered = reactionOrder.flatMap((each) =>
    each === reaction ? sameReaction : list.filter((old) => old.reaction === each),
  );
  return { kind: 'done', result: found(saveOrder(subject.kind, ordered).find((saved) => saved.id === item.id)) };
}

/** Positions and scores both come from the order, never the other way round. */
function saveOrder(kind: RankKind, ordered: Ranked[]): Ranked[] {
  const saved = ordered.map((item, index) => {
    const alike = ordered.filter((other) => other.reaction === item.reaction);
    const [lowest, highest] = scoreRange[item.reaction];
    const score = highest - ((highest - lowest) * (alike.indexOf(item) + 0.5)) / alike.length;
    return { ...item, position: index + 1, score: Math.round(score * 10) / 10 };
  });
  state.ranked = [...state.ranked.filter((item) => item.subject.kind !== kind), ...saved];
  return saved;
}

function rankedOf(kind: RankKind): Ranked[] {
  return state.ranked.filter((item) => item.subject.kind === kind).sort((a, b) => a.position - b.position);
}

function subjectsOf(kind: RankKind): RankSubject[] {
  if (kind === 'trip') {
    return state.pastTrips.map(({ id, name, stops }) => ({ kind, pastTripId: id, name, photo: stops[0]?.city.photo ?? null }));
  }
  const cities = [...new Map(state.pastTrips.flatMap((trip) => trip.stops).map(({ city }) => [city.id, city])).values()];
  if (kind === 'city') return cities.map((city) => ({ kind, city }));
  return [...new Map(cities.map((city) => [city.countryCode, city.country]))].map(([countryCode, country]) => {
    const { cities: visited, years } = visitsIn(countryCode);
    return { kind, countryCode, country, photo: samplePhoto(country), cityCount: visited.length, years };
  });
}

function keyOf(subject: RankSubject): string {
  if (subject.kind === 'city') return `city-${subject.city.id}`;
  return subject.kind === 'country' ? `country-${subject.countryCode}` : `trip-${subject.pastTripId}`;
}
