import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Place } from './clean.ts';
import { applyReviewed, fixSights, type FamousSight } from './sights.ts';

const tower: FamousSight = {
  wikidataId: 'Q1',
  isSight: true,
  englishName: 'Old Tower',
  names: ['Old Tower', 'Torre Vieja'],
  aliases: ['Tower'],
  wikipedias: 40,
  latitude: 10,
  longitude: 10,
};

function place(changes: Partial<Place>): Place {
  return {
    overtureId: 'a',
    foursquareId: null,
    areaId: 'test',
    name: 'Old Tower',
    latitude: 10,
    longitude: 10,
    kind: 'sight',
    category: 'monument',
    address: null,
    website: null,
    confidence: 0.9,
    sourceUpdatedAt: null,
    sources: ['meta'],
    ...changes,
  };
}

test('removes copies in the wrong spot when one is right, even if a wrong one is more trusted', () => {
  const right = place({ overtureId: 'right', confidence: 0.8 });
  const wrong = [
    place({ overtureId: 'far', latitude: 10.05, confidence: 0.99 }),
    place({ overtureId: 'suffix', name: 'Torre Vieja, Town, Country', latitude: 10.02 }),
  ];
  const fixed = fixSights([...wrong, right], [tower]);
  assert.deepEqual(fixed.places, [right]);
  assert.deepEqual(fixed.changes.map((change) => change.action), ['removed', 'removed']);
});

test('moves the best copy when every copy is wrong, without its address', () => {
  const fixed = fixSights(
    [
      place({ overtureId: 'low', latitude: 10.03, confidence: 0.8 }),
      place({ overtureId: 'high', latitude: 10.05, address: '1 Wrong Street' }),
      place({ overtureId: 'long-name', name: 'Old Tower, Town', latitude: 10.05, confidence: 0.99 }),
    ],
    [tower],
  );
  assert.equal(fixed.places.length, 1);
  assert.equal(fixed.places[0].overtureId, 'high');
  assert.equal(fixed.places[0].latitude, 10);
  assert.equal(fixed.places[0].address, null);
  assert.deepEqual(fixed.places[0].sources, ['meta', 'Wikidata']);
});

test('moves an English copy next to a right one that people could not find by name', () => {
  const fixed = fixSights(
    [place({ overtureId: 'right', name: 'Torre Vieja' }), place({ overtureId: 'english', latitude: 10.05 })],
    [tower],
  );
  assert.deepEqual(
    fixed.places.map(({ overtureId, latitude }) => [overtureId, latitude]),
    [['right', 10], ['english', 10]],
  );
});

test('leaves other kinds of place, other names and shared names alone', () => {
  const places = [
    place({ overtureId: 'restaurant', kind: 'food', latitude: 10.05 }),
    place({ overtureId: 'other', name: 'Old Tower Museum', latitude: 10.05 }),
    place({ overtureId: 'short', name: 'The Tower', latitude: 10.05 }),
    place({ overtureId: 'church', kind: 'worship', latitude: 10.05 }),
    place({ overtureId: 'shared', name: 'Town Museum', latitude: 10.05 }),
  ];
  const museums: FamousSight[] = ['Q2', 'Q3'].map((wikidataId, index) => ({
    ...tower,
    wikidataId,
    isSight: index === 0,
    names: ['Town Museum'],
  }));
  assert.deepEqual(fixSights(places, [tower, ...museums]), { places, changes: [] });
});

test('applies the reviewed list and leaves every other place alone', () => {
  const other = place({ overtureId: 'other', name: 'Old Tower Second Floor', latitude: 10.05 });
  const fixed = applyReviewed(
    [other, place({ overtureId: 'gone', latitude: 10.05 }), place({ overtureId: 'moved', latitude: 10.05, address: '1 Wrong Street' })],
    [
      { overtureId: 'gone', wikidataId: 'Q1', action: 'remove' },
      { overtureId: 'moved', wikidataId: 'Q1', action: 'move' },
      { overtureId: 'not-in-the-data', wikidataId: 'Q1', action: 'remove' },
    ],
    [tower],
  );
  assert.deepEqual(fixed.places.map((kept) => kept.overtureId), ['other', 'moved']);
  assert.equal(fixed.places[1].latitude, 10);
  assert.equal(fixed.places[1].address, null);
  assert.deepEqual(fixed.changes.map((change) => change.action), ['removed', 'moved']);
});
