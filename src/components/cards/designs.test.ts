import assert from 'node:assert/strict';
import { test } from 'node:test';

import { designsFor, missingFor, numbersOn, pixelsOf, shownNumbers, showsLine, tripDesigns, waysToSend } from './designs';

test('a trip that has ended makes the five trip cards, and never the invite tag', () => {
  assert.deepEqual(designsFor('ended-trip'), ['boarding-pass', 'receipt', 'in-four', 'title-card', 'contact-sheet']);
});

test('a trip still ahead makes only the invite tag', () => {
  assert.deepEqual(designsFor('trip-ahead'), ['invite-tag']);
});

test('your globe and a place card need no trip', () => {
  assert.deepEqual(designsFor('globe'), ['globe']);
  assert.deepEqual(designsFor('place'), ['place']);
});

test('nothing offers the route card', () => {
  const offered = (['ended-trip', 'trip-ahead', 'globe', 'place'] as const).flatMap(designsFor) as string[];
  assert.equal(offered.includes('route'), false);
});

test('In four needs four ranked places', () => {
  assert.match(missingFor('in-four', { rankedPlaces: 3, photos: 50 }) ?? '', /has 3/);
  assert.equal(missingFor('in-four', { rankedPlaces: 4, photos: 0 }), null);
});

test('a contact sheet needs six of their own photos', () => {
  assert.match(missingFor('contact-sheet', { rankedPlaces: 9, photos: 0 }) ?? '', /found none/);
  assert.match(missingFor('contact-sheet', { rankedPlaces: 9, photos: 5 }) ?? '', /found 5/);
  assert.equal(missingFor('contact-sheet', { rankedPlaces: 0, photos: 6 }), null);
});

test('the pass, the receipt and the title card need nothing more than the trip', () => {
  for (const design of ['boarding-pass', 'receipt', 'title-card'] as const) {
    assert.equal(missingFor(design, { rankedPlaces: 0, photos: 0 }), null, design);
  }
});

test('a number shows only if the card has room for it, it is ticked and it is known', () => {
  const everything = ['days', 'cities', 'miles', 'score', 'friends', 'photos', 'plan'] as const;
  assert.deepEqual(shownNumbers('boarding-pass', everything, everything), ['days', 'cities', 'miles', 'score', 'friends']);
  // Unticked.
  assert.deepEqual(shownNumbers('boarding-pass', ['days', 'miles'], everything), ['days', 'miles']);
  // Ticked, but nobody knows it: left off, not printed as a zero.
  assert.deepEqual(shownNumbers('receipt', everything, ['days', 'score']), ['days', 'score']);
  // Ticked and known, but this card has no room for it.
  assert.deepEqual(shownNumbers('contact-sheet', everything, everything), ['photos']);
  assert.deepEqual(shownNumbers('place', everything, everything), []);
});

test('every trip card can show at least one number', () => {
  for (const design of tripDesigns) assert.ok(numbersOn(design).length > 0, design);
});

test('the line above Change reads as a sentence', () => {
  assert.equal(showsLine('boarding-pass', []), 'Shows no numbers');
  assert.equal(showsLine('boarding-pass', ['days']), 'Shows days');
  assert.equal(showsLine('boarding-pass', ['days', 'cities']), 'Shows days and cities');
  assert.equal(showsLine('boarding-pass', ['days', 'cities', 'miles']), 'Shows days, cities and miles');
  assert.equal(showsLine('invite-tag', ['friends']), 'Shows how many are going');
});

const adult = { isUnder18: false, hasMetaAppId: true };
const under18 = { isUnder18: true, hasMetaAppId: true };

test('with the Meta app ID, a story is the first row', () => {
  assert.deepEqual(waysToSend('boarding-pass', adult), ['instagram-story', 'message', 'trip-chat', 'photos']);
});

test('without the Meta app ID the story row is gone and Save to Photos stays', () => {
  assert.deepEqual(waysToSend('receipt', { isUnder18: false, hasMetaAppId: false }), ['message', 'trip-chat', 'photos']);
});

test('under 18, the trip cards and the globe go anywhere', () => {
  for (const design of [...tripDesigns, 'globe'] as const) {
    assert.deepEqual(waysToSend(design, under18), ['instagram-story', 'message', 'trip-chat', 'photos'], design);
  }
});

test('under 18, the invite tag and the place card go to Message or the trip chat only', () => {
  assert.deepEqual(waysToSend('invite-tag', under18), ['message', 'trip-chat']);
  assert.deepEqual(waysToSend('place', under18), ['message', 'trip-chat']);
});

test('the place card is never a story, for anyone', () => {
  assert.equal(waysToSend('place', adult).includes('instagram-story'), false);
  assert.equal(waysToSend('invite-tag', adult).includes('instagram-story'), true);
});

test('cards are 1080 by 1920, but the place card, which is 1200 by 630', () => {
  assert.deepEqual(pixelsOf('receipt'), { width: 1080, height: 1920 });
  assert.deepEqual(pixelsOf('place'), { width: 1200, height: 630 });
});
