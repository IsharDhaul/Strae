// The three-answer vote on a bar or club, and what someone under 18 gets, on the sample trips.

import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';

Object.assign(globalThis, { __DEV__: true });
const { resetSampleChats, sampleChatSource } = await import('@/components/chat/sample-chat');
const { hasThreeAnswers, resultLine } = await import('@/components/chat/words');
const { readSample, resetSamples } = await import('@/components/trip/sample-trips');

beforeEach(() => {
  resetSamples();
  resetSampleChats();
});

/** Watched, as an open chat is, because the sample trips share the IDs of their votes. */
async function votesOn(tripId: string) {
  const stop = sampleChatSource.watchChat(tripId, () => {});
  const { items } = await sampleChatSource.getChat(tripId);
  return { stop, votes: items.flatMap((item) => (item.kind === 'vote' ? [item.vote] : [])) };
}

const stopNames = (tripId: string) => readSample(tripId).plan?.days.flatMap(({ stops }) => stops.map(({ place }) => place?.name ?? null));

for (const [tripId, answer] of [
  ['sample-member', 'yes-without-me'],
  ['sample-nightlife', 'yes-without-me'],
  ['sample-nightlife', 'yes'],
] as const) {
  test(`${tripId}: "${answer}" is the third yes of four, so the bar is in the plan`, async () => {
    const { stop, votes } = await votesOn(tripId);
    const bar = votes.find(({ place }) => place?.name === 'Sample Bar');
    assert.ok(bar && hasThreeAnswers(bar));
    const closed = await sampleChatSource.castVote(bar.id, answer);
    stop();
    assert.equal(closed.result?.kind, 'placed');
    assert.equal(resultLine(closed, closed.ballots), 'Passed, 3 of 4');
    assert.ok(stopNames(tripId)?.includes('Sample Bar'));
  });
}

test('under 18: bars keep a name and nothing else, and a casino keeps nothing', async () => {
  const { stop, votes } = await votesOn('sample-member');
  stop();
  assert.deepEqual(votes.map(({ place }) => place?.name ?? null), [null, 'Sample Club', 'Sample Bar']);
  for (const { place } of votes) {
    if (place) assert.deepEqual([place.photo, place.description, place.hours, place.isNameOnly], [null, null, null, true]);
  }
});

test('under 18: a bar is not found in search and can’t be proposed', async () => {
  const liked = await sampleChatSource.getLikedPlaces('sample-member');
  const bar = liked.find(({ place }) => place?.isNameOnly)?.place;
  assert.ok(bar);
  assert.deepEqual(await sampleChatSource.searchPlaces('sample', bar.city.id, 'sample-member'), []);
  await assert.rejects(sampleChatSource.addPlaces('sample-member', [bar.id], null), { reason: 'not-allowed' });
  assert.ok((await sampleChatSource.searchPlaces('sample', bar.city.id, 'sample-nightlife')).length > 0);
});

test('nobody 18 or over: every bar stays hidden', async () => {
  const { stop, votes } = await votesOn('sample-all-under-18');
  stop();
  assert.ok(votes.every(({ place }) => place === null));
  assert.equal(stopNames('sample-all-under-18')?.filter((name) => name === null).length, 3);
});
