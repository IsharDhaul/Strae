/// <reference types="node" />
// The reveal's film against made-up plans: `npm test`. It checks what is run and how long it takes.

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { samplePlan } from '@/lib/sample/trips';
import type { JourneyLeg, Plan, Stop } from '@/lib/shapes';
import { covered, frameAt, momentCovered } from './film';
import { leadInFilm } from './lead-in-film';
import { walkedDay as walkedDayOf } from './scenes';

const stage = { width: 390, height: 844, top: 59, bottom: 34, plan: { top: 120, bottom: 420 } };
const [train, boat] = samplePlan.journey;
const walkedDay = walkedDayOf(samplePlan);
assert.ok(train && boat && walkedDay, 'the sample plan has a train, a boat and a day to walk');

const filmOf = (plan: Plan) => leadInFilm(plan, stage);
const namesOf = (plan: Plan) => filmOf(plan)?.words.map(({ title }) => title) ?? [];
const planOf = (journey: JourneyLeg[], stops: Stop[]): Plan => ({
  ...samplePlan,
  journey,
  days: stops.length > 0 ? [{ ...walkedDay, stops }] : [],
});
/** The day's stops over again, each a little further on, with no way known between them. */
const manyStops = (count: number): Stop[] =>
  Array.from({ length: count }, (_, i) => {
    const stop = walkedDay.stops[i % walkedDay.stops.length];
    const place = stop.place && { ...stop.place, name: `Stop ${i + 1}`, latitude: stop.place.latitude + i * 0.002 };
    return { ...stop, id: `made-up-${i}`, place, travel: i === 0 ? null : { mode: 'walk', minutes: 5, distanceMeters: 300, routeLine: null } };
  });

test('the sample trip is run in a few seconds, every place named in order', () => {
  const film = filmOf(samplePlan);
  assert.ok(film);
  assert.ok(film.ms > 3000 && film.ms < 6500, `${film.ms} ms`);
  const stops = walkedDay.stops.flatMap(({ place }) => (place ? [place.name] : []));
  assert.deepEqual(
    film.words.map(({ title }) => title),
    [train.fromStop, train.toStop, boat.fromStop, boat.toStop, ...stops],
  );
  // The names follow one another with no gap, and the last holds to the end.
  film.words.forEach((words, i) => assert.equal(words.to, film.words[i + 1]?.from ?? film.ms));
});

test('the traveller never goes at one even speed, and ends where the line ends', () => {
  const film = filmOf(samplePlan);
  assert.ok(film);
  const ride = film.strokes.find(({ id }) => id === train.id);
  assert.ok(ride);
  const quarter = (ride.to - ride.from) / 4;
  const shares = [1, 2, 3, 4].map((n) => covered(n / 4));
  // It pulls away, runs, and takes longer to settle than it took to leave.
  assert.ok(shares[0] < 0.25 && shares[1] > 0.5 && 1 - shares[2] < 0.1, shares.join(' '));
  assert.ok(Math.abs(covered(momentCovered(0.3)) - 0.3) < 0.001);
  const first = frameAt(film, ride.from + quarter).drawn.at(-1);
  const whole = frameAt(film, ride.to).drawn.at(-1);
  assert.ok(first && whole && first.length < whole.length);
  assert.deepEqual(frameAt(film, ride.to).head, ride.line.at(-1));
});

test('a plan with nothing to travel has no film', () => {
  assert.equal(filmOf(planOf([], [])), null);
  assert.equal(filmOf(planOf([{ ...train, routeLine: null }], [])), null);
});

test('one stop alone is shown and named', () => {
  const film = filmOf(planOf([], manyStops(1)));
  assert.ok(film);
  assert.deepEqual(namesOf(planOf([], manyStops(1))), ['Stop 1']);
  assert.ok(film.ms < 2000, `${film.ms} ms`);
});

test('a long trip is run more briskly and still names every place', () => {
  const five = Array.from({ length: 5 }, (_, i) => ({ ...train, id: `made-up-leg-${i}`, fromStop: `From ${i}`, toStop: `To ${i}` }));
  const plan = planOf(five, manyStops(6));
  const film = filmOf(plan);
  assert.ok(film);
  assert.equal(namesOf(plan).length, 10 + 6);
  assert.ok(film.ms <= 9000, `${film.ms} ms`);
  assert.equal(film.ticks.length, 5);
});

test('a leg to or from Home is not travelled, and an 18+ stop is left out', () => {
  const home: JourneyLeg = { ...train, id: 'made-up-home', from: { kind: 'home' }, fromStop: 'Home station' };
  const hidden = manyStops(3).map((stop, i) => (i === 1 ? { ...stop, place: null } : stop));
  assert.deepEqual(namesOf(planOf([home, boat], hidden)), [boat.fromStop, boat.toStop, 'Stop 1', 'Stop 3']);
});

test('a journey with no line is skipped and the rest still runs', () => {
  assert.deepEqual(namesOf(planOf([{ ...train, routeLine: null }, boat], [])), [boat.fromStop, boat.toStop]);
});
