import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cleanPlaces, missingLandmarks, type Area, type OvertureRow } from './clean.ts';

const area: Area = { id: 'test', name: 'Test', west: 0, south: 0, east: 1, north: 1, landmarks: [] };

function row(changes: Partial<OvertureRow>): OvertureRow {
  return {
    id: 'a',
    name: 'Old Castle',
    latitude: 0.5,
    longitude: 0.5,
    category: 'castle',
    confidence: 0.9,
    status: null,
    address: null,
    website: null,
    sources: [{ dataset: 'Foursquare', recordId: 'fsq1', updatedAt: '2026-01-02' }],
    ...changes,
  };
}

test('keeps a good place, with its Foursquare ID and sources', () => {
  const [place] = cleanPlaces([row({})], area);
  assert.equal(place.kind, 'sight');
  assert.equal(place.foursquareId, 'fsq1');
  assert.equal(place.sourceUpdatedAt, '2026-01-02');
  assert.deepEqual(place.sources, ['Foursquare']);
});

test('drops closed, doubtful, nameless and irrelevant places', () => {
  const rows = [
    row({ status: 'permanently_closed' }),
    row({ status: 'temporarily_closed' }),
    row({ confidence: 0.5 }),
    row({ name: ' ' }),
    row({ category: 'dental_clinic' }),
  ];
  assert.deepEqual(cleanPlaces(rows, area), []);
});

test('merges the same name nearby and keeps the more trusted record', () => {
  const rows = [
    row({ id: 'worse', name: 'OLD CASTLE', confidence: 0.8, latitude: 0.5005 }),
    row({ id: 'better', name: 'Old Cástle', confidence: 0.95 }),
    row({ id: 'elsewhere', latitude: 0.6 }),
  ];
  assert.deepEqual(
    cleanPlaces(rows, area).map((place) => place.overtureId),
    ['better', 'elsewhere'],
  );
});

test('marks bars and clubs as nightlife, which under-18 accounts must not see', () => {
  const rows = ['bar', 'dance_club', 'casino', 'brewery'].map((category) => row({ id: category, name: category, category }));
  assert.deepEqual(
    cleanPlaces(rows, area).map((place) => place.kind),
    ['nightlife', 'nightlife', 'nightlife', 'nightlife'],
  );
});

test('reports a landmark that is not there, ignoring accents and capitals', () => {
  const places = cleanPlaces([row({ name: 'Torre de Belém' })], area);
  assert.deepEqual(missingLandmarks(places, { ...area, landmarks: ['TORRE DE BELEM', 'Lost Tower'] }), ['Lost Tower']);
});
