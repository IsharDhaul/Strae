import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ShotList } from './schema.ts';

const segment = {
  voice: null,
  screenText: 'Get up early for this one',
  query: 'city rooftops sunrise',
  backupQuery: 'old town rooftops',
  mustShow: 'Rooftops in early morning light',
  placeId: null,
  sourceUrl: null,
};
const quick = { id: 'rooftops-at-sunrise', format: 'quick', city: 'Lisbon', title: 'Rooftops at sunrise', segments: [segment] };

/** The part of the shot list each problem is in, such as "segments.0.query". */
function problems(shotList: unknown): string[] {
  return ShotList.safeParse(shotList).error?.issues.map((issue) => issue.path.join('.')) ?? [];
}

test('a quick clip needs no narration', () => {
  assert.deepEqual(problems(quick), []);
});

test('lists and guides need narration in every segment', () => {
  const spoken = { ...segment, voice: 'Start at the castle.' };
  for (const format of ['list', 'guide']) {
    assert.deepEqual(problems({ ...quick, format, segments: [spoken, spoken] }), []);
    const result = ShotList.safeParse({ ...quick, format, segments: [spoken, segment] });
    assert.equal(result.error?.issues[0].message, 'Lists and guides need narration in every segment');
    assert.equal(ShotList.safeParse({ ...quick, format, segments: [{ ...segment, voice: '' }] }).success, false);
  }
});

test('an ID that is unsafe as a folder name is rejected', () => {
  for (const id of ['../secrets', 'Rooftops', 'two words', '']) assert.deepEqual(problems({ ...quick, id }), ['id']);
});

test('a source must be a link', () => {
  const withSource = (sourceUrl: string) => ({ ...quick, segments: [{ ...segment, sourceUrl }] });
  assert.deepEqual(problems(withSource('https://example.com/fact')), []);
  assert.deepEqual(problems(withSource('the tourism board')), ['segments.0.sourceUrl']);
});

test('missing searches, unknown formats and too few or too many segments are rejected', () => {
  assert.deepEqual(problems({ ...quick, segments: [{ ...segment, query: '', backupQuery: '', mustShow: '' }] }), [
    'segments.0.query',
    'segments.0.backupQuery',
    'segments.0.mustShow',
  ]);
  assert.deepEqual(problems({ ...quick, format: 'vlog' }), ['format']);
  assert.deepEqual(problems({ ...quick, segments: [] }), ['segments']);
  assert.deepEqual(problems({ ...quick, segments: Array(13).fill(segment) }), ['segments']);
});
