// Checks the order Search gives cities and countries in (PRD R7), and shows it. To see the top five
// for every search and how long each took:
//   cd pipeline && npm run names
// Or for your own words:
//   npm run names -- "san jo" Lagos

import assert from 'node:assert/strict';
import { test } from 'node:test';

import exceptions from '../../src/lib/cities/exceptions.json' with { type: 'json' };
import { allCities } from '../../src/lib/cities/index.ts';
import { closestName, findByName, type NameMatch } from '../../src/lib/cities/names.ts';

/** What must come first. A country is only its name. */
const FIRST: Record<string, string> = {
  Lisbon: 'Lisbon, Portugal',
  Lis: 'Lisbon, Portugal',
  Lima: 'Lima, Peru',
  Peru: 'Peru',
  India: 'India',
  Paris: 'Paris, France',
  London: 'London, United Kingdom',
  Rom: 'Rome, Italy',
  Rome: 'Rome, Italy',
  Athens: 'Athens, Greece',
  Florence: 'Florence, Italy',
  Venice: 'Venice, Italy',
  Valencia: 'Valencia, Spain',
  Cordoba: 'Córdoba, Spain',
  Granada: 'Granada, Spain',
  'San Jose': 'San José, Costa Rica',
  Georgia: 'Georgia',
  Mexico: 'Mexico',
  'Sao Paulo': 'São Paulo, Brazil',
  UK: 'United Kingdom',
  USA: 'United States',
  'Lisbon US': 'Lisbon, United States',
  Holland: 'The Netherlands',
  Seville: 'Sevilla, Spain',
};

const started = performance.now();
findByName('zz');
const readingMs = performance.now() - started;

const asked = process.argv.slice(2);
const times: number[] = [];
console.log(`Reading the ${allCities().length.toLocaleString('en-US')} cities, once: ${readingMs.toFixed(0)} ms\n`);
for (const words of asked.length > 0 ? asked : [...Object.keys(FIRST), 'Lisbom']) show(words);
times.sort((a, b) => a - b);
console.log(`\nA search took ${times[times.length >> 1].toFixed(1)} ms in the middle, ${times[times.length - 1].toFixed(1)} ms at most, on this computer.`);

for (const [words, first] of Object.entries(FIRST)) {
  test(`${words} gives ${first}`, () => assert.equal(nameOf(findByName(words)[0]), first));
}

test('a misspelling finds nothing, and suggests the real name', () => {
  assert.deepEqual(findByName('Lisbom'), []);
  assert.equal(closestName('Lisbom'), 'Lisbon');
  assert.equal(closestName('Barcelnoa'), 'Barcelona');
  assert.equal(closestName('qqqqqq'), null);
});

test('at most two others share the main city’s name, and adding a country finds the rest', () => {
  for (const words of ['Lisbon', 'Paris', 'San Jose', 'Springfield']) {
    const [main] = cities(words);
    assert.ok(cities(words).filter((city) => plain(city.name) === plain(main.name)).length <= 3, words);
  }
  assert.equal(cities('Peru').filter((city) => city.name === 'Peru').length, 2);
  const inUs = cities('Lisbon, US');
  assert.ok(inUs.length > 3);
  assert.ok(inUs.every((city) => city.countryCode === 'US'));
});

test('others with the name go below well-known cities', () => {
  const found = cities('Lis').map(({ name, countryCode }) => `${name} ${countryCode}`);
  assert.ok(found.indexOf('Lishui CN') < found.indexOf('Lisbon US'));
});

test('accents and capitals make no difference, and one letter is too short', () => {
  assert.deepEqual(findByName('SÃO PAULO'), findByName('sao paulo'));
  assert.ok(findByName('li').length > 0);
  assert.deepEqual(findByName('l'), []);
});

test('extra spaces make no difference', () => {
  assert.deepEqual(findByName('new  york'), findByName('new york'));
  assert.deepEqual(findByName(' paris   france '), findByName('paris france'));
});

test('nothing is listed twice', () => {
  for (const words of ['Fes', 'Delhi', 'Antigua', 'san', 'Georgia']) {
    const names = findByName(words).map((match) => (match.kind === 'city' ? match.city.id : match.countryCode));
    assert.equal(new Set(names).size, names.length, words);
  }
});

test('every exception is a real city, and comes first for its name', () => {
  const byId = new Map(allCities().map((city) => [city.id, city]));
  for (const { id, city } of exceptions.preferred) {
    const name = city.split(',')[0];
    assert.equal(byId.get(id)?.name, name);
    assert.equal(cities(name)[0].id, id, city);
  }
  for (const { id, city, names } of exceptions.alsoCalled) {
    assert.equal(byId.get(id)?.name, city);
    for (const name of names) assert.equal(cities(name)[0].id, id, name);
  }
});

function show(words: string): void {
  const start = performance.now();
  const found = findByName(words);
  const ms = performance.now() - start;
  times.push(ms);
  const line = found.length > 0 ? found.slice(0, 5).map(nameOf).join(' | ') : `Nothing. Did you mean ${closestName(words)}?`;
  console.log(`${words.padEnd(10)} ${ms.toFixed(1).padStart(5)} ms  ${line}`);
}

function nameOf(match: NameMatch): string {
  return match.kind === 'country' ? match.country : `${match.city.name}, ${match.city.country}`;
}

function cities(words: string) {
  return findByName(words).flatMap((match) => (match.kind === 'city' ? [match.city] : []));
}

function plain(name: string): string {
  return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}
