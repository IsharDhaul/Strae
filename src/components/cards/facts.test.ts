import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { City, PastTrip } from '@/lib/shapes';

import { spread, tripFactsFrom, type Known } from './facts';

const city = (id: number, name: string, latitude: number, longitude: number): City => ({
  id,
  name,
  countryCode: 'JP',
  country: 'Japan',
  region: null,
  latitude,
  longitude,
  photo: { url: `https://example.com/${name}.jpg`, credit: null },
});
const boston = { ...city(1, 'Boston', 42.36, -71.06), country: 'United States', countryCode: 'US' };
const tokyo = city(2, 'Tokyo', 35.69, 139.69);
const kyoto = city(3, 'Kyoto', 35.01, 135.77);
const osaka = city(4, 'Osaka', 34.69, 135.5);

const trip: PastTrip = {
  id: 'trip-1',
  name: 'Tokyo to Osaka',
  addedFrom: 'photos',
  tripId: null,
  month: '2025-04',
  days: 9,
  score: 8.9,
  stops: [
    { city: tokyo, mode: 'plane', days: 4, score: 8.5 },
    { city: kyoto, mode: 'train', days: 3, score: 9.6 },
    { city: osaka, mode: 'train', days: 2, score: null },
  ],
};

const nothing: Known = { homes: null, mainCity: null, started: null, chosen: null, members: null, found: null };
const uris = (name: string, count: number) => Array.from({ length: count }, (_, index) => `ph://${name}-${index}`);

test('with nothing from the phone, a card still has the trip and its cities', () => {
  const facts = tripFactsFrom(trip, nothing);
  assert.equal(facts.start, null);
  assert.equal(facts.dates, null);
  assert.equal(facts.friends, null);
  assert.equal(facts.photoCount, null);
  assert.deepEqual(facts.photos, []);
  assert.equal(facts.favourite, null);
  // The first city's own photo stands behind the pass.
  assert.equal(facts.cover, 'https://example.com/Tokyo.jpg');
  assert.equal(facts.decidedBy, 'you');
});

test('scored cities stand in for places, best first, and unscored ones are left out', () => {
  const { places } = tripFactsFrom(trip, nothing);
  assert.deepEqual(places.map((place) => [place.name, place.score]), [['Kyoto', 9.6], ['Tokyo', 8.5]]);
});

test('the start is where they lived then, and only this function’s caller decides to show it', () => {
  const facts = tripFactsFrom(trip, { ...nothing, homes: { main: boston, others: [] }, mainCity: boston });
  assert.deepEqual(facts.start, { name: 'Boston', latitude: boston.latitude, longitude: boston.longitude });
});

test('a trip that starts within 50 miles of home has no way there to show', () => {
  const near = { ...city(9, 'Yokohama', 35.44, 139.64) };
  const facts = tripFactsFrom(trip, { ...nothing, homes: { main: near, others: [] }, mainCity: near });
  assert.equal(facts.start, null);
});

test('their own photos give the dates, the count, six for the sheet and the cover', () => {
  const found = new Map([
    [tokyo.id, { uris: uris('tokyo', 10), from: '2025-04-03', to: '2025-04-06' }],
    [kyoto.id, { uris: uris('kyoto', 21), from: '2025-04-07', to: '2025-04-09' }],
    [osaka.id, { uris: uris('osaka', 4), from: '2025-04-10', to: '2025-04-11' }],
  ]);
  const facts = tripFactsFrom(trip, { ...nothing, found });
  assert.deepEqual(facts.dates, { from: '2025-04-03', to: '2025-04-11' });
  assert.equal(facts.photoCount, 35);
  assert.equal(facts.photos.length, 6);
  assert.equal(facts.photos[0], 'ph://tokyo-0');
  assert.equal(facts.photos[5], 'ph://osaka-3');
  // With none picked, the favourite is from the middle of the city with the most photos.
  assert.equal(facts.cover, 'ph://kyoto-10');
  assert.equal(facts.photos[facts.favourite ?? -1], 'ph://kyoto-10');
});

test('the photo they picked is the favourite and the cover', () => {
  const found = new Map([[tokyo.id, { uris: uris('tokyo', 12), from: '2025-04-03', to: '2025-04-06' }]]);
  const facts = tripFactsFrom(trip, { ...nothing, found, chosen: 'file:///picked.jpg' });
  assert.equal(facts.cover, 'file:///picked.jpg');
  assert.equal(facts.photos.length, 6);
  assert.equal(facts.photos[facts.favourite ?? -1], 'file:///picked.jpg');
});

test('fewer than six photos: no favourite, so no circle on a sheet that can’t be made', () => {
  const found = new Map([[tokyo.id, { uris: uris('tokyo', 3), from: '2025-04-03', to: '2025-04-04' }]]);
  const facts = tripFactsFrom(trip, { ...nothing, found });
  assert.equal(facts.photos.length, 3);
  assert.equal(facts.favourite, null);
});

test('a group is only ever a count', () => {
  const facts = tripFactsFrom(trip, { ...nothing, members: 4 });
  assert.equal(facts.friends, 3);
  assert.equal(facts.decidedBy, 'group-vote');
  assert.equal(tripFactsFrom(trip, { ...nothing, members: 1 }).decidedBy, 'you');
});

test('what nothing can provide yet is left empty, not made up', () => {
  const facts = tripFactsFrom(trip, nothing);
  assert.equal(facts.plan, null);
  assert.equal(facts.bestDay, null);
});

test('spread takes evenly from the whole list, ends included', () => {
  assert.deepEqual(spread([1, 2, 3], 6), [1, 2, 3]);
  assert.deepEqual(spread([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 6), [0, 2, 4, 6, 8, 10]);
});
