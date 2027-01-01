import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { QueueClip } from '../../supabase/functions/_shared/review-clip.ts';
import {
  addClips, approval, clock, firstHole, isOld, isReason, isWatched, joinParts, lengthOf, lookFirst, neverBecause, newDraft, plainWords,
  reasonsFor, safeLink, stillMissing, wordsOf,
} from './page/rules.ts';

const short: QueueClip = {
  id: 'a', source: 'strae-short', addedAt: '2026-12-31', caption: '', seconds: 10, city: { name: 'Testville', country: 'Somewhere' },
  places: [
    { id: 'bar', name: 'Bar', kind: 'nightlife', isClosed: false, atSecond: 1 },
    { id: 'sight', name: 'Sight', kind: 'sight', isClosed: false, atSecond: 2 },
  ],
  tags: null, licenseVersion: 'pixabay', uploader: null, short: { words: ['Hi'], footage: [], music: null },
  links: { video: 'https://example.com/v', picture: 'https://example.com/p' },
};
const upload: QueueClip = { ...short, source: 'user-upload', licenseVersion: '1', uploader: 'someone', caption: 'Mine', short: null };
const done = { ...newDraft(), caption: 'Hello', showsNightlife: true, watched: [[0, 10]] as [number, number][] };

test('a video counts as watched only when all of it played', () => {
  assert.equal(isWatched([], 10), false);
  assert.equal(isWatched([[0, 9]], 10), false, 'stopped early');
  assert.equal(isWatched([[0, 2], [8, 10]], 10), false, 'skipped the middle');
  assert.equal(isWatched([[9, 10]], 10), false, 'skipped to the end');
  assert.equal(isWatched([[0, 9.8]], 10), true, 'players stop just before the end');
  assert.equal(isWatched([[5, 10], [0, 5.1]], 10), true, 'the skipped part was played later');
  for (const seconds of [NaN, Infinity, 0]) assert.equal(isWatched([[0, 10]], seconds), false, 'a video that has not loaded');
});

test('what played before new links still counts', () => {
  const both = joinParts([[0, 4]], [[3.9, 7], [8, 10]]);
  assert.deepEqual(both, [[0, 7], [8, 10]]);
  assert.equal(firstHole(both), 7);
  assert.equal(isWatched(joinParts(both, [[6.5, 8.2]]), 10), true);
});

test('approve waits for the video and every answer', () => {
  assert.deepEqual(stillMissing(short, done, 10), []);
  assert.equal(stillMissing(short, newDraft(), NaN).length, 3);
  assert.equal(stillMissing(upload, newDraft(), NaN).length, 2, 'an upload has its own caption');
  for (const draft of [
    { ...done, watched: [] }, { ...done, caption: ' \n ' }, { ...done, caption: 'x'.repeat(151) }, { ...done, showsNightlife: null },
  ]) {
    assert.equal(stillMissing(short, draft, 10).length, 1, JSON.stringify(draft));
  }
  assert.equal(stillMissing(short, done, NaN).length, 1, 'a video that won’t load');
});

test('a short starts with its drafted caption, which still needs the video watched', () => {
  const drafted = { ...short, caption: 'A slow walk by the water' };
  const draft = newDraft(drafted);
  assert.equal(draft.caption, 'A slow walk by the water');
  assert.equal(stillMissing(drafted, draft, 10).length, 2, 'the video and nightlife');
  assert.equal(newDraft(upload).caption, '', 'an upload’s caption is never a draft');
});

test('nightlife has to be yes while a nightlife place stays', () => {
  const no = { ...done, showsNightlife: false };
  assert.match(stillMissing(short, no, 10)[0], /has to be yes, or take that place off/);
  assert.deepEqual(stillMissing(short, { ...no, removed: ['bar'] }, 10), []);
  assert.equal(stillMissing(short, { ...no, removed: ['sight'] }, 10).length, 1);
  assert.match(stillMissing(upload, no, 10)[0], /has to be yes\.$/);
});

test('says at once when a clip can never be approved', () => {
  assert.equal(neverBecause(short), null);
  assert.equal(neverBecause({ ...short, licenseVersion: 'sample' }), null, 'a stock license is not an upload’s');
  assert.equal(neverBecause(upload), null);
  for (const licenseVersion of ['sample-1', ' SAMPLE', '', ' ']) assert.match(neverBecause({ ...upload, licenseVersion })!, /sample terms/);
  assert.match(neverBecause({ ...short, licenseVersion: null })!, /no active license/);
  assert.match(neverBecause({ ...short, links: null })!, /no video/);
  assert.match(neverBecause({ ...short, city: null })!, /city or length/);
  assert.equal(stillMissing({ ...upload, licenseVersion: null }, done, 10).length, 1);
});

test('an approval sends a caption and places for a short only', () => {
  assert.deepEqual(approval(short, { ...done, caption: ' Hello ', removed: ['bar'] }),
    { action: 'approve', clipId: 'a', showsNightlife: true, caption: 'Hello', removePlaces: ['bar'] });
  assert.deepEqual(approval(upload, { ...done, removed: ['bar'] }), { action: 'approve', clipId: 'a', showsNightlife: true });
});

test('text is counted as the database counts it', () => {
  assert.equal(lengthOf(' 🌍🌍 \n'), 2);
  assert.ok(isReason('x'.repeat(200)) && !isReason('x'.repeat(201)) && !isReason('  '));
  for (const source of ['strae-short', 'user-upload', 'creator-upload'] as const) assert.ok(reasonsFor(source).every(isReason));
  assert.notDeepEqual(reasonsFor('strae-short'), reasonsFor('user-upload'));
});

test('words that were not saved never look like a video without words', () => {
  const words = (saved: string[] | null) => wordsOf({ words: saved, footage: [], music: null });
  assert.equal(words(null), 'The words were not saved. Read them in the video.');
  assert.equal(words([]), 'This video shows no words.');
  assert.deepEqual(words(['A', 'B']), ['A', 'B']);
});

test('footage to check by eye comes first, and only secure links open', () => {
  const footage = [{ id: 1, checkByEye: false }, { id: 2, checkByEye: true }, { id: 3, checkByEye: false }, { id: 4, checkByEye: true }];
  assert.deepEqual(lookFirst(footage).map(({ id }) => id), [2, 4, 1, 3]);
  assert.equal(safeLink('https://pixabay.com/videos/1'), 'https://pixabay.com/videos/1');
  for (const url of ['http://pixabay.com', 'javascript:alert(1)', ' https://x.com', 'HTTPS://x.com', 'https://', '']) assert.equal(safeLink(url), null, url);
});

test('a page of the queue adds each clip once and renews the ones already there', () => {
  const page = addClips([{ id: 'a', link: 1 }, { id: 'b', link: 1 }], [{ id: 'b', link: 2 }, { id: 'c', link: 2 }, { id: 'c', link: 2 }]);
  assert.deepEqual(page, [{ id: 'a', link: 1 }, { id: 'b', link: 2 }, { id: 'c', link: 2 }]);
});

test('links are renewed shortly before their hour is over', () => {
  assert.equal(isOld(0, 3600, 50 * 60_000), false);
  assert.equal(isOld(0, 3600, 58 * 60_000), true);
});

test('times and refusals are plain', () => {
  assert.deepEqual([0, 9.9, 61].map(clock), ['0:00', '0:09', '1:01']);
  assert.equal(plainWords('not in review'), 'Someone already decided this one.');
  for (const odd of ['failed', 'toString', 'PGRST301']) assert.equal(plainWords(odd), 'Something went wrong. Try again.');
});
