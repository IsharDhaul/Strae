import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { styles, video } from '../config.ts';
import { TopicDropped } from './errors.ts';
import { chooseStyle, lookalikesFor, markStyle, STYLES, timelineOf, wordsOver } from './styles.ts';

/** Every number of clips a style can end up with. */
const cases = STYLES.flatMap((style) => {
  const { keep, shots } = styles[style];
  return Array.from({ length: shots.max - keep + 1 }, (_, i) => ({ style, shots: keep + i }));
});

test('every style lasts 8 to 15 seconds, however many clips pass', () => {
  for (const { style, shots } of cases) {
    const seconds = timelineOf(style, shots).pictures.reduce((sum, one) => sum + one.seconds, 0);
    assert.ok(seconds >= video.minSeconds && seconds <= video.maxSeconds, `${style} with ${shots} lasts ${seconds}`);
  }
});

test('every clip is shown, only from the part that was checked, and never twice in a row', () => {
  for (const { style, shots } of cases) {
    const { pictures } = timelineOf(style, shots);
    const name = `${style} with ${shots}`;
    assert.equal(new Set(pictures.map(({ shot }) => shot)).size, shots, name);
    pictures.forEach(({ shot, from, seconds }, i) => {
      assert.ok(from >= 0 && from + seconds <= styles[style].seconds + 1e-9, name);
      assert.notEqual(shot, pictures[i - 1]?.shot, name);
      const before = pictures.slice(0, i).filter((one) => one.shot === shot);
      assert.ok(before.length <= 1, `${name} shows a clip three times`);
      for (const one of before) assert.ok(from - (one.from + one.seconds) >= 2, `${name} shows almost the same moment twice`);
    });
  }
});

test('the switch says what it is not, waits, and names the city on the drop', () => {
  const timeline = timelineOf('switch', 8);
  const words = wordsOver(timeline, { style: 'switch', notCity: 'Bali', city: 'New York' }, Array(8).fill(null));
  assert.deepEqual(words.slice(0, 7), ['This is not Bali', 'This is not Bali', 'This is not Bali', 'This is…', 'This is…', 'This is…', 'New York']);
  assert.equal(words[timeline.drop!], 'New York');
  assert.equal(words.at(-1), 'New York');
  // The name comes with a clip nobody has seen yet.
  assert.ok(!timeline.pictures.slice(0, timeline.drop!).some(({ shot }) => shot === timeline.pictures[timeline.drop!].shot));
});

test('the drop has words on its first and last picture only', () => {
  const timeline = timelineOf('drop', 6);
  const words = wordsOver(timeline, { style: 'drop', notCity: null, city: 'New York' }, ['Start', null, null, null, null, 'End']);
  assert.deepEqual([words[0], words.at(-1), words.filter(Boolean).length], ['Start', 'End', 2]);
  assert.equal(timeline.drop, 1);
});

test('a city is never compared with itself', () => {
  assert.ok(lookalikesFor('New York').includes('Paris'));
  assert.ok(!lookalikesFor('Paris').includes('Paris'));
  assert.ok(!lookalikesFor('Los Angeles').includes('Los Angeles'));
});

test('styles take turns, and only those the city has clips for', () => {
  const work = mkdtempSync(join(tmpdir(), 'styles-'));
  const pick = (id: string, clips: number, style: (typeof STYLES)[number] | null = null) => chooseStyle({ id, city: 'New York', style }, () => clips, work);
  const made = ['a', 'b', 'c', 'd', 'e'].map((id) => {
    const style = pick(id, 20);
    markStyle({ id }, style, work);
    return style;
  });
  assert.deepEqual(made, ['switch', 'drop', 'day', 'reveal', 'switch']);
  // The same short again gets the same one.
  assert.equal(pick('e', 20), 'switch');
  assert.equal(pick('f', 3), 'reveal');
  assert.equal(pick('f', 5), 'day');
  assert.equal(pick('f', 20, 'reveal'), 'reveal');
  assert.throws(() => pick('f', 5, 'switch'), (error) => error instanceof TopicDropped && /5 usable clips.*takes 9.*would fit: day, reveal/.test(error.message));
  assert.throws(() => pick('f', 2), /not enough footage/);
});
