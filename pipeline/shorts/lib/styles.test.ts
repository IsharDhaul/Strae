import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { styles, video } from '../config.ts';
import { TopicDropped } from './errors.ts';
import { chooseStyle, lookalikesFor, markStyle, rankingSize, STYLES, timelineOf, wordsOver } from './styles.ts';

/** Every number of clips a style can end up with. */
const cases = STYLES.flatMap((style) => {
  const { keep, shots } = styles[style];
  return Array.from({ length: shots.max - keep + 1 }, (_, i) => ({ style, shots: keep + i })).filter((one) => style !== 'pick' || one.shots % 2 === 0);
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
    pictures.forEach(({ shot, from, seconds, isContinued }, i) => {
      if (isContinued) {
        const before = pictures[i - 1];
        assert.ok(before.shot === shot && Math.abs(before.from + before.seconds - from) < 1e-9 && from + seconds <= styles[style].seconds, `${name} doesn't go on where it was`);
        return;
      }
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
  const made = ['a', 'b', 'c', 'd', 'e', 'x', 'y'].map((id) => {
    const style = pick(id, 20);
    markStyle({ id }, style, work);
    return style;
  });
  assert.deepEqual(made, ['switch', 'drop', 'ranking', 'day', 'pick', 'reveal', 'switch']);
  // The same short again gets the same one.
  assert.equal(pick('y', 20), 'switch');
  assert.equal(pick('f', 3), 'reveal');
  assert.equal(pick('f', 5), 'ranking');
  assert.equal(pick('f', 20, 'reveal'), 'reveal');
  assert.throws(() => pick('f', 5, 'switch'), (error) => error instanceof TopicDropped && /5 usable clips.*takes 9.*would fit: ranking, day, reveal/.test(error.message));
  assert.throws(() => pick('f', 2), /not enough footage/);
});

test('a ranking counts down what is left, with number one on the drop', () => {
  for (const [lines, expected] of [
    [['Rooftops', 'Rivers', 'Bridges'], ['3. Rooftops', '2. Rivers', '1. Bridges']],
    [['Parks', 'Rooftops', 'Rivers', 'Skylines', 'Bridges'], ['5. Parks', '4. Rooftops', '3. Rivers', '2. Skylines', '1. Bridges']],
  ]) {
    const timeline = timelineOf('ranking', lines.length);
    const words = wordsOver(timeline, { style: 'ranking', notCity: null, city: 'New York', hook: 'Views, ranked' }, lines);
    assert.deepEqual(words, ['Views, ranked', ...expected, "What's your number 1?"]);
    assert.equal(words[timeline.drop!], expected.at(-1));
    assert.equal(words.length, timeline.pictures.length);
  }
});

test('a ranking has the size a person set, or what the city has clips for with one to spare', () => {
  assert.deepEqual([4, 5, 6, 20].map((clips) => rankingSize(null, clips, 'New York')), [3, 4, 5, 5]);
  assert.equal(rankingSize(3, 20, 'New York'), 3);
  assert.throws(() => rankingSize(5, 5, 'New York'), (error) => error instanceof TopicDropped && /takes 6. Try --count 4/.test(error.message));
});
