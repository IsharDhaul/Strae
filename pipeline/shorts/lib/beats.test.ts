import assert from 'node:assert/strict';
import { test } from 'node:test';

import { beats } from '../config.ts';
import { cutTimes, soundIn, type Sound } from './beats.ts';
import { timelineOf } from './styles.ts';

/** Clicks over a soft tone, every `every` seconds. From `louderAt` everything is much louder. Always the same, because the noise is counted out. */
function track(seconds: number, every: number, louderAt = Infinity): Float32Array {
  let seed = 1;
  const noise = () => {
    seed = (seed * 16_807) % 2_147_483_647;
    return seed / 1_073_741_824 - 1;
  };
  return Float32Array.from({ length: Math.round(seconds * beats.rate) }, (_, i) => {
    const time = i / beats.rate;
    const volume = time >= louderAt ? 0.6 : 0.06;
    const sinceClick = time % every;
    return volume * (0.4 * Math.sin(2 * Math.PI * 220 * time) + (sinceClick < 0.05 ? noise() * (1 - sinceClick / 0.05) : 0));
  });
}
const wantedIn = (lengths: number[]) => lengths.slice(0, -1).map((_, i) => lengths.slice(0, i + 1).reduce((sum, one) => sum + one, 0));

test('hits are found where the clicks are', () => {
  const { hits } = soundIn(track(10, 0.5));
  assert.ok(hits.length >= 17, `${hits.length} hits`);
  for (const { time } of hits) assert.ok(Math.abs(time - Math.round(time * 2) / 2) < 0.04, `a hit at ${time}`);
});

test('the drop of the music comes with the picture that needs it, and the other cuts meet its hits', () => {
  const sound = soundIn(track(40, 0.5, 12));
  const { pictures, drop } = timelineOf('switch', 8);
  const lengths = pictures.map(({ seconds }) => seconds);
  const total = lengths.reduce((sum, one) => sum + one, 0);
  const wanted = wantedIn(lengths);
  const { start, cuts, hasDrop } = cutTimes(wanted, total, drop! - 1, sound);
  assert.equal(hasDrop, true);
  assert.ok(Math.abs(start + cuts[drop! - 1] - 12) < 0.04, `the drop is at ${start + cuts[drop! - 1]}`);
  assert.ok(cuts.every((cut, i) => cut - (cuts[i - 1] ?? 0) >= beats.shortestShot - 1e-9 && Math.abs(cut - wanted[i]) <= beats.reach));
  const onHits = cuts.filter((cut) => sound.hits.some(({ time }) => Math.abs(time - start - cut) < 0.001));
  assert.ok(onHits.length > cuts.length / 2, `${onHits.length} of ${cuts.length} cuts are on a hit`);
});

test('music that never gets louder starts at its beginning', () => {
  const { start, hasDrop, cuts } = cutTimes([1, 2], 9, 0, soundIn(track(30, 0.5)));
  assert.deepEqual([start, hasDrop, cuts.length], [0, false, 2]);
});

test('without hits, cuts stay where the style wants them', () => {
  const silent: Sound = { hits: [], levels: [], stepSeconds: 0.01, seconds: 30 };
  assert.deepEqual(cutTimes([1, 2, 3.5], 9, null, silent).cuts, [1, 2, 3.5]);
});

test('a drop too near the start or the end of the track is not used', () => {
  for (const louderAt of [1, 27]) assert.equal(cutTimes([3.3], 12, 0, soundIn(track(30, 0.5, louderAt))).hasDrop, false);
});
