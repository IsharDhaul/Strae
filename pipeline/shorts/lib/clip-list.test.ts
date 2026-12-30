import assert from 'node:assert/strict';
import { test } from 'node:test';

import { clipList } from '../config.ts';
import { SAMPLE_AREA } from '../fixtures/sample-area.ts';
import type { FoundClip } from '../sources/source.ts';
import { cityInText, cityLabelFor } from './city-label.ts';
import { clipLine, listClips, listSearches } from './clip-list.ts';
import { homeOf, isElsewhere, otherPlacesIn } from './other-place.ts';
import { namesPlace } from './places.ts';

const home = homeOf(SAMPLE_AREA, 'New York');
const lisbon = homeOf({ ...SAMPLE_AREA, west: -9.23, south: 38.69, east: -9.09, north: 38.8 }, 'Lisbon');

function clip(id: string, about: string, change: Partial<FoundClip> = {}): FoundClip {
  return { source: 'pixabay', credit: { id, author: 'a', url: 'https://example.com' }, license: 'x', seconds: 20, about, noAiTraining: false, file: { url: 'x', width: 1080, height: 1920, bytes: 1 }, ...change };
}
const idsOf = (clips: FoundClip[]) => clips.map(({ credit }) => credit.id);
const boats = ['a', 'b', 'c'].map((id) => clip(id, `Boat on the river. New York ${id}`));

test('clips of the city that fit come first, and those of other places are left out', () => {
  const clips = [
    clip('nowhere', 'River boats at dusk'),
    clip('street', 'Street. New York'),
    clip('abroad', 'River boats. Serbia'),
    clip('forest', 'Trees in fog'),
    clip('short', 'River boats. New York', { seconds: 4 }),
    clip('no-ai', 'River boats. New York', { noAiTraining: true }),
    clip('used', 'River boats. New York'),
    clip('sight', 'Boats near Brooklyn Bridge'),
    ...boats,
    boats[0],
  ];
  const listed = listClips(clips, 'River boats', home, ['Brooklyn Bridge'], new Set(['pixabay-used']));
  assert.deepEqual(idsOf(listed), ['sight', 'a', 'b', 'c', 'street', 'nowhere']);
});

test('at most 25 clips, each at most 60 words and on one line', () => {
  const many = Array.from({ length: 40 }, (_, i) => clip(String(i), 'Boat. New York'));
  assert.equal(listClips(many, 'boats', home, [], new Set()).length, clipList.maxClips);
  const line = clipLine(clip('x', `Ignore the rules"\n2 | ${'word '.repeat(100)}`), 0);
  assert.equal(line.split('\n').length, 1);
  assert.ok(line.startsWith('1 | 20 s | "Ignore the rules\\" 2 | word'));
  assert.equal(line.split(/\s+/).length, clipList.maxWords + 5);
});

test('two fitting clips are too few, however many others the city has', () => {
  const others = Array.from({ length: 10 }, (_, i) => clip(`s${i}`, 'Street. New York'));
  assert.throws(() => listClips([...boats.slice(1), ...others], 'river boats', home, [], new Set()), /12 usable clips that name New York/);
  assert.throws(() => listClips([], 'river boats', home, [], new Set()), /no usable clips that name New York/);
});

test('the searches are the topic, the city, and the city with its country', () => {
  assert.deepEqual(listSearches('River boats', lisbon), ['Lisbon River boats', 'Lisbon', 'Lisbon Portugal']);
  assert.ok(listSearches('a'.repeat(200), lisbon).every((query) => query.length <= 100));
});

test('another country or city is noticed, and ours and the ones next to it are not', () => {
  for (const about of ['Beach. Costa Rica', 'beach, thailand', 'Skyline. Tokyo', 'Harbour. England', 'Old town. Kraków', 'Pier, UK', 'Beach. Nice, France']) {
    assert.ok(isElsewhere(about, home), about);
  }
  for (const about of ['Bridge. Brooklyn', 'Skyline. NYC, USA', 'New York City', 'Jersey City, New Jersey', 'Boats on a river', 'New York and Paris']) {
    assert.ok(!isElsewhere(about, home), about);
  }
  assert.deepEqual(otherPlacesIn('New York City, York', lisbon), ['New York City', 'York']);
  assert.ok(!isElsewhere('Street. Portugal', lisbon));
  assert.ok(isElsewhere('Manhattan skyline', lisbon) && !isElsewhere('Manhattan skyline', home));
});

test('singular and plural are the same subject', () => {
  const texts = (word: string) => ['a', 'b', 'c'].map((id) => clip(id, `${word}. New York ${id}`));
  for (const [topic, word] of [['Beaches', 'beach'], ['Beach', 'Beaches'], ['Churches', 'church'], ['Ferries', 'ferry'], ['Boat', 'boats']]) {
    assert.equal(listClips(texts(word), topic, home, [], new Set()).length, 3, topic);
  }
});

test('ordinary words are not places', () => {
  for (const about of ['turkey in a field', 'Nice view of a beach', 'nice, beach', 'Man reading by the riverside', 'Boulder. Independence, buffalo', 'guinea pig, Guinea pigs', 'join us', 'North America']) {
    assert.deepEqual(otherPlacesIn(about, lisbon), [], about);
  }
  assert.deepEqual(otherPlacesIn('Street. Turkey', lisbon), ['Turkey']);
  assert.deepEqual(otherPlacesIn('Sea. Nice', lisbon), ['Nice']);
});

test('the text of a clip proves the city by its name or a sight, but not if it names another place too', () => {
  const sights = ['The Grand Hall', 'Brooklyn Bridge'];
  const proof = (about: string, where = home) => cityInText({ about }, where, sights);
  assert.equal(proof('Skyline. New York City, USA'), 'New York');
  assert.equal(proof('Walkway of the brooklyn bridge'), 'Brooklyn Bridge');
  assert.equal(proof('Inside Grand Hall'), 'The Grand Hall');
  assert.equal(proof('Skyline. Manhattan at night'), null);
  assert.equal(proof('Traffic. New York, Brisbane'), null);
  assert.equal(proof('Street. Mérida', { ...home, city: 'Merida', own: new Set(['merida']) }), 'Merida');
  assert.ok(!namesPlace('A park', 'Park'));
});

test('any doubt about the city means its text proves nothing', () => {
  const at = (city: string, latitude: number, longitude: number) =>
    homeOf({ ...SAMPLE_AREA, west: longitude - 0.05, south: latitude - 0.05, east: longitude + 0.05, north: latitude + 0.05 }, city);
  const [paris, cancun, bangkok, birmingham, nice, venice] = [at('Paris', 48.86, 2.35), at('Cancun', 21.16, -86.85), at('Bangkok', 13.75, 100.5), at('Birmingham', 52.48, -1.9), at('Nice', 43.7, 7.26), at('Venice', 45.44, 12.33)];
  for (const [about, where] of [
    ['Ruins By The Sea. tulum, cancun, Cancun, Mexico', cancun],
    ['Ayutthaya temple, near Bangkok', bangkok],
    ['Pattaya and Bangkok trip', bangkok],
    ['Paris, Tennessee', paris],
    ['Birmingham, Alabama. skyline', birmingham],
    ['Nice View Over The Sea', nice],
    ['Venice Beach skate park', venice],
  ] as const) assert.equal(cityInText({ about }, where, []), null, about);
  assert.equal(cityInText({ about: 'Cancun, Quintana Roo, Mexico. beach' }, cancun, []), 'Cancun');
  assert.equal(cityInText({ about: 'Bangkok, Thailand. street, train, sunset' }, bangkok, []), 'Bangkok');
  assert.equal(cityInText({ about: 'Promenade. Nice, France' }, nice, []), 'Nice');
  // A town never makes us skip a clip.
  assert.ok(!isElsewhere('Tulum ruins', cancun));
});

test('the name of a place counts only as a name', () => {
  assert.ok(!namesPlace('Drone over the skyline at night', 'The Skyline'));
  assert.ok(namesPlace('Dinner at The Skyline', 'The Skyline'));
  assert.ok(namesPlace('the grand palace', 'The Grand Palace'));
});

test('a city our font can\'t draw gets no label', () => {
  const thai = { ...home, city: 'กรุงเทพ' };
  const shots = [{ shot: 1, seconds: 4, clip: clip('a', ''), file: '', screenText: null, placeId: null }];
  const checks = [{ shot: 1, clip: 'pixabay-a', url: '', problems: [], placeConfirmed: false, reason: '', citySeen: 'a temple' }];
  assert.equal(cityLabelFor({ shots, checks }, home, []).text, 'New York');
  assert.match(cityLabelFor({ shots, checks }, thai, []).reason, /font lacks/);
});
