/// <reference types="node" />
// The photo import against made-up photo libraries: `npm test`. No real photo or place is in here.

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { allMileRows, routesOf } from '@/components/home/journeys';
import { globeOf, tripsOnGlobe } from '@/components/onboarding/globe-data';
import type { City } from '../cities';
import { homesAt, isNearAny, pastHomes, type Homes, type OtherHome } from '../homes';
import type { MainCityLeg, PastTrip } from '../shapes';
import { findLived } from './lived';
import { cities, lived, photosOf, whiteMountains } from './made-up-photos';
import { makeCityNamer } from './photo';
import { doubtAbout, findTrips, firstDay, lengthOf, merge, milesAway, nameOf, toSend, type FoundTrip } from './trips';

const { boston, newYork, chicago, london, paris, singapore, bangkok, tokyo, lisbon, montreal, washington } = cities;
const nameCity = makeCityNamer();
const homesWith = (main: City, ...others: OtherHome[]): Homes => ({ main, others });
const nowhereElse = { trips: {}, days: {} };

type Photos = ReturnType<typeof photosOf>;
const suggested = (photos: Photos, main: City) =>
  findLived(photos, main, nameCity).map(({ city, from, to, why }) => [city.name, from, to, why]);
const find = (photos: Photos, homes: Homes) => findTrips(photos, homes, nameCity).trips;
const ticked = (trips: FoundTrip[]) => trips.filter(({ isOn }) => isOn);
const told = (trips: FoundTrip[]) => trips.map((trip) => `${trip.from.name} > ${nameOf(trip)}, ${lengthOf(trip)}`);
/** What someone gets who says yes to every place they are asked about. */
const agreed = (photos: Photos, main: City) =>
  homesWith(main, ...findLived(photos, main, nameCity).filter(({ why }) => why === 'lived'));

const yearsInSingapore = photosOf([
  { at: boston, from: '2018-01-03', to: '2018-08-20', every: 3 },
  { at: singapore, from: '2018-08-25', to: '2022-06-10', every: 3 },
  { at: boston, from: '2022-06-15', to: '2023-12-20', every: 3 },
  // Taken while living there.
  { at: bangkok, from: '2019-03-08', to: '2019-03-11' },
  { at: tokyo, from: '2020-01-10', to: '2020-01-19' },
  { at: boston, from: '2019-12-18', to: '2020-01-05' },
  { at: boston, from: '2021-07-01', to: '2021-08-10', every: 2 },
  // Back as a visitor, after moving away.
  { at: singapore, from: '2023-05-02', to: '2023-05-09' },
]);

test('years in Singapore: one question, and only the real trips', () => {
  assert.deepEqual(suggested(yearsInSingapore, boston), [['Singapore', '2018-08', '2022-06', 'lived']]);
  assert.deepEqual(told(find(yearsInSingapore, agreed(yearsInSingapore, boston))), [
    'Singapore > Bangkok, 4',
    'Singapore > Tokyo, 10',
    'Boston > Singapore, 8',
  ]);
});

test('the bug this fixes: without the past home, living in Singapore looks like dozens of trips', () => {
  const sparse = photosOf([
    { at: boston, from: '2018-01-03', to: '2018-08-20', every: 3 },
    { at: singapore, from: '2018-08-25', to: '2022-06-10', every: 5 },
  ]);
  assert.ok(find(sparse, homesWith(boston)).length > 100);
  assert.equal(find(sparse, agreed(sparse, boston)).length, 0);
});

const londonTerm = photosOf([
  { at: boston, from: '2023-06-01', to: '2024-01-12', every: 2 },
  { at: london, from: '2024-01-15', to: '2024-05-24', every: 2 },
  { at: boston, from: '2024-05-27', to: '2024-12-20', every: 2 },
  { at: boston, from: '2024-03-20', to: '2024-04-02', every: 2 },
  { at: paris, from: '2024-02-16', to: '2024-02-18' },
  { at: lisbon, from: '2024-04-26', to: '2024-04-29' },
]);

test('a London term: visits to Boston are not trips, and weekends away start from London', () => {
  assert.deepEqual(suggested(londonTerm, boston), [['London', '2024-01', '2024-05', 'lived']]);
  assert.deepEqual(told(find(londonTerm, agreed(londonTerm, boston))), ['London > Paris, 3', 'London > Lisbon, 4']);
});

test('a weekend near Boston in the middle of the term is judged from Boston', () => {
  const photos = photosOf([
    { at: london, from: '2024-01-15', to: '2024-05-24', every: 2 },
    { at: boston, from: '2024-03-20', to: '2024-04-04' },
    { at: whiteMountains, from: '2024-03-30', to: '2024-03-31' },
  ]);
  const [weekend, ...rest] = find(photos, homesWith(boston, lived(london, '2024-01', '2024-05')));
  assert.equal(rest.length, 0);
  assert.equal(weekend.from.name, 'Boston');
  assert.equal(weekend.nearMiss, 'close');
});

const atHome = { at: boston, from: '2024-01-01', to: '2024-12-20', every: 2 };

test('a hiking weekend near home is a near miss, and three nights make it a trip', () => {
  const weekend = find(photosOf([atHome, { at: whiteMountains, from: '2024-07-13', to: '2024-07-14' }]), homesWith(boston));
  assert.deepEqual(weekend.map(({ isOn, nearMiss }) => [isOn, nearMiss]), [[false, 'close']]);
  assert.equal(doubtAbout(weekend[0], weekend)?.kind, 'near-miss');
  const longer = find(photosOf([atHome, { at: whiteMountains, from: '2024-07-12', to: '2024-07-15' }]), homesWith(boston));
  assert.deepEqual(longer.map(({ isOn, nearMiss }) => [isOn, nearMiss]), [[true, null]]);
});

test('a day in the mountains is daily life', () => {
  assert.equal(find(photosOf([atHome, { at: whiteMountains, from: '2024-07-13' }]), homesWith(boston)).length, 0);
});

test('a weekend in New York is a trip, and a day there is a near miss', () => {
  const photos = photosOf([atHome, { at: newYork, from: '2024-05-04', to: '2024-05-05' }, { at: newYork, from: '2024-09-07' }]);
  assert.deepEqual(suggested(photos, boston), []);
  assert.deepEqual(find(photos, homesWith(boston)).map(({ isOn, nearMiss }) => [isOn, nearMiss]), [
    [true, null],
    [false, 'no-night'],
  ]);
});

test('another country needs only one night, however close it is', () => {
  const life = { at: montreal, from: '2024-01-01', to: '2024-12-20', every: 2 };
  const [trip] = find(photosOf([life, { at: whiteMountains, from: '2024-10-12', to: '2024-10-13' }]), homesWith(montreal));
  assert.ok(milesAway(trip) < 150);
  assert.equal(trip.isOn, true);
});

test('irregular photos: bursts and quiet weeks don’t change the answer', () => {
  for (let seed = 1; seed <= 30; seed += 1) {
    // Always the same "random" days for a seed, so a failure can be run again.
    let state = seed;
    const random = () => (state = (state * 16807) % 2147483647) / 2147483647;
    const photos = yearsInSingapore.filter(({ id }) => {
      const isAway = /2019-03-(08|09|1[01])|2020-01-1\d|2023-05-0\d/.test(id);
      return isAway || random() < 0.35;
    });
    const homes = agreed(photos, boston);
    assert.deepEqual(homes.others.map(({ city }) => city.name), ['Singapore'], `seed ${seed}`);
    assert.equal(ticked(find(photos, homes)).length, 3, `seed ${seed}`);
  }
});

test('a move in the middle of the year', () => {
  const photos = photosOf([
    { at: chicago, from: '2024-01-02', to: '2025-06-14', every: 2 },
    { at: boston, from: '2025-06-18', to: '2025-12-15', every: 2 },
    { at: washington, from: '2025-04-11', to: '2025-04-13' },
    { at: washington, from: '2025-10-10', to: '2025-10-12' },
    // Looking for a flat.
    { at: boston, from: '2025-05-09', to: '2025-05-11' },
    { at: chicago, from: '2025-09-05', to: '2025-09-08' },
  ]);
  assert.deepEqual(suggested(photos, boston), [['Chicago', '2024-01', '2025-06', 'lived']]);
  assert.deepEqual(told(find(photos, agreed(photos, boston))), [
    'Chicago > Washington, 3',
    'Boston > Chicago, 4',
    'Boston > Washington, 3',
  ]);
});

test('few photos: nothing is guessed about homes, and trips are still found', () => {
  const photos = photosOf([
    { at: boston, from: '2023-01-05', to: '2024-12-01', every: 40, photos: 1 },
    { at: lisbon, from: '2023-07-03', photos: 1 },
    { at: lisbon, from: '2023-07-05', photos: 1 },
    { at: tokyo, from: '2024-03-14', photos: 1 },
  ]);
  assert.deepEqual(suggested(photos, boston), []);
  const trips = find(photos, homesWith(boston));
  assert.deepEqual(told(ticked(trips)), ['Boston > Lisbon, 3']);
  assert.deepEqual(trips.filter(({ isOn }) => !isOn).map(nameOf), ['Tokyo']);
});

test('no photos, and photos with no place', () => {
  assert.deepEqual(suggested([], boston), []);
  const found = findTrips([{ id: 'a', takenAt: 0, place: null }], homesWith(boston), nameCity);
  assert.deepEqual(found, { trips: [], skipped: { nearHome: 0, withoutPlace: 1 } });
});

test('long holidays are not places lived in', () => {
  const photos = photosOf([
    { at: boston, from: '2023-01-01', to: '2024-12-20', every: 2 },
    { at: lisbon, from: '2023-07-01', to: '2023-08-10' },
    { at: tokyo, from: '2024-03-01', to: '2024-03-21' },
  ]);
  assert.deepEqual(suggested(photos, boston), []);
  assert.equal(ticked(find(photos, homesWith(boston))).length, 2);
});

test('two current homes: going between them is never a trip, even before the second one', () => {
  const photos = photosOf([
    { at: boston, from: '2024-01-01', to: '2024-12-20', every: 2 },
    { at: newYork, from: '2024-02-10', to: '2024-02-13' },
    { at: newYork, from: '2024-09-01', to: '2024-09-20' },
    { at: washington, from: '2024-09-21', to: '2024-09-23' },
    { at: washington, from: '2024-11-08', to: '2024-11-10' },
  ]);
  assert.deepEqual(told(find(photos, homesWith(boston, lived(newYork, null, null)))), [
    'New York City > Washington, 3',
    'Boston > Washington, 3',
  ]);
});

test('a second city they live in now, and one they only keep going back to', () => {
  const college = photosOf([
    { at: boston, from: '2024-01-01', to: '2024-08-25', every: 2 },
    { at: chicago, from: '2024-08-28', to: '2024-12-15', every: 2 },
  ]);
  assert.deepEqual(suggested(college, boston), [['Chicago', '2024-08', null, 'lived']]);
  const visits = Array.from({ length: 11 }, (_, month) => {
    const start = `2024-${String(month + 1).padStart(2, '0')}`;
    return { at: newYork, from: `${start}-10`, to: `${start}-11` };
  });
  assert.deepEqual(suggested(photosOf([atHome, ...visits]), boston), [['New York City', '2024-01', null, 'often']]);
});

test('a gap in the photos can be merged back into one trip', () => {
  const photos = photosOf([atHome, { at: tokyo, from: '2024-04-01', to: '2024-04-14' }]).filter(
    ({ id }) => !/2024-04-(0[4-9])/.test(id),
  );
  const trips = find(photos, homesWith(boston));
  assert.equal(trips.length, 2);
  const doubt = doubtAbout(trips[1], trips);
  assert.equal(doubt?.kind, 'one-trip');
  assert.equal(lengthOf(merge(trips, trips[0], trips[1])[0]), 14);
});

// ---------- Where they lived then, in everything that draws or counts ----------

const abroad = homesWith(boston, lived(singapore, '2018-08', '2022-06'));
const shown = (city: City) => ({ ...city, region: null, photo: null });
const pastTrip = (id: string, city: City, month: string): PastTrip => ({
  id,
  name: city.name,
  addedFrom: 'photos',
  tripId: null,
  month,
  days: 4,
  stops: [{ city: shown(city), mode: null, days: 4, score: null }],
  score: null,
});

test('globes: each route starts and ends where they lived then', () => {
  const [bangkokTrip] = find(yearsInSingapore, abroad);
  const [drawn] = globeOf(tripsOnGlobe([bangkokTrip])).routes;
  assert.deepEqual(drawn.cities.map(({ name }) => name), ['Singapore', 'Bangkok', 'Singapore']);

  const starts = { homes: abroad, mainCity: shown(boston), started: nowhereElse };
  const routes = routesOf([pastTrip('new', tokyo, '2023-03'), pastTrip('old', bangkok, '2019-03')], starts);
  assert.deepEqual(routes.map(({ cities: all }) => all[0].name), ['Singapore', 'Boston']);
  assert.deepEqual(pastHomes(abroad).map(({ name }) => name), ['Singapore']);
});

test('globes: a trip the phone knows left from the second home starts there', () => {
  const homes = homesWith(boston, lived(chicago, null, null));
  const starts = { homes, mainCity: shown(boston), started: { trips: { b: chicago.id }, days: {} } };
  const routes = routesOf([pastTrip('b', tokyo, '2024-03'), pastTrip('a', tokyo, '2024-02')], starts);
  assert.deepEqual(routes.map(({ cities: all }) => all[0].name), ['Boston', 'Chicago']);
});

test('miles: counted from where they lived then, and not at all near it', () => {
  const homes = homesWith(boston, lived(london, '2027-01', '2027-05'), lived(chicago, null, null));
  const leg = (city: City, month: string, journey: string): MainCityLeg => ({
    direction: 'out', city: shown(city), mode: null, loggedOn: `${month}-20`, journey, month,
  });
  const rows = allMileRows(
    { total: 0, legs: [], mainCityLegs: [
      leg(paris, '2027-02', 'a'), leg(paris, '2027-08', 'b'), leg(london, '2027-03', 'c'), leg(tokyo, '2027-09', '2027-09-20'), leg(chicago, '2027-10', 'e'),
    ] },
    { homes, mainCity: shown(boston), started: { trips: {}, days: { '2027-09-20': chicago.id } } },
  );
  assert.deepEqual(rows.map(({ from, to }) => `${from} > ${to}`), ['Chicago > Tokyo', 'Boston > Paris', 'London > Paris']);
});

test('photo matching: photos near a home they had that month are left out', () => {
  assert.equal(isNearAny(homesAt(abroad, '2020-01'), singapore), true);
  assert.equal(isNearAny(homesAt(abroad, '2023-05'), singapore), false);
  assert.equal(isNearAny(homesAt(abroad, '2020-01'), boston), true);
});

test('nothing about a home is sent: only cities away, a month and days', () => {
  const homes = agreed(londonTerm, boston);
  const sent = find(londonTerm, homes).map(toSend);
  for (const trip of sent) {
    assert.deepEqual(Object.keys(trip).sort(), ['addedFrom', 'month', 'name', 'stops']);
    for (const stop of trip.stops) assert.ok(stop.cityId !== boston.id && stop.cityId !== london.id);
  }
  assert.deepEqual(sent.map(({ month }) => month), ['2024-02', '2024-04']);
  assert.equal(firstDay(find(londonTerm, homes)[0]), '2024-02-16');
});
