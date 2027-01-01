import assert from 'node:assert/strict';
import { test } from 'node:test';

import { findCity } from '@/lib/cities';
import type { City, PastTrip } from '@/lib/shapes';

import { listed, tripsNear } from './home-change';

function city(latitude: number, longitude: number): City {
  const found = findCity(latitude, longitude);
  if (!found) throw new Error(`No city near ${latitude}, ${longitude}`);
  return { ...found, region: null, photo: null };
}

const boston = city(42.3601, -71.0589);
const providence = city(41.824, -71.4128);
const newYork = city(40.7128, -74.006);
const lisbon = city(38.7223, -9.1393);
const porto = city(41.1579, -8.6291);

const trip = (id: string, name: string, cities: City[], addedFrom: PastTrip['addedFrom'] = 'photos'): PastTrip => ({
  id,
  name,
  addedFrom,
  tripId: null,
  month: '2025-04',
  days: cities.length * 2,
  stops: cities.map((each) => ({ city: each, mode: null, days: 2, score: null })),
  score: null,
});

test('a trip with nothing near the new home is left alone', () => {
  assert.deepEqual(tripsNear([trip('a', 'Lisbon to Porto', [lisbon, porto])], boston), []);
});

test('a trip that was all near the new home goes whole', () => {
  const [change] = tripsNear([trip('a', 'Providence', [providence])], boston);
  assert.deepEqual(change, { pastTripId: 'a', leaving: ['Providence'], trip: null });
});

test('only the near city goes, and a name the trip got by itself follows', () => {
  const [change] = tripsNear([trip('a', 'Providence to Lisbon', [providence, newYork, lisbon])], boston);
  assert.deepEqual(change.leaving, ['Providence']);
  assert.equal(change.trip?.name, `${newYork.name} to Lisbon`);
  assert.deepEqual(change.trip?.stops, [
    { cityId: newYork.id, days: 2 },
    { cityId: lisbon.id, days: 2 },
  ]);
  assert.equal(change.trip?.month, '2025-04');
});

test('a name someone gave the trip stays', () => {
  const [change] = tripsNear([trip('a', 'Spring break', [providence, lisbon])], boston);
  assert.equal(change.trip?.name, 'Spring break');
});

test('a trip planned in Strae can lose a city too', () => {
  const [change] = tripsNear([trip('a', 'Providence to Lisbon', [providence, lisbon], 'strae')], boston);
  assert.equal(change.trip?.name, 'Lisbon');
  assert.deepEqual(change.trip?.stops, [{ cityId: lisbon.id, days: 2 }]);
});

test('names read as a sentence', () => {
  assert.equal(listed(['Salem']), 'Salem');
  assert.equal(listed(['Salem', 'Lowell']), 'Salem and Lowell');
  assert.equal(listed(['Salem', 'Lowell', 'Worcester']), 'Salem, Lowell and Worcester');
});
