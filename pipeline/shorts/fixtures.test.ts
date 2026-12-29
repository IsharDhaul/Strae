// Checks that the saved answers in fixtures/ agree with each other and with the shot list format,
// so a stage's test can trust them. It does not show that the real services answer this way.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import type { Place } from '../places/clean.ts';
import { ShotList } from './schema.ts';

type ClaudeAnswer = { content: { type: string; text?: string }[] };
type PixabayAnswer = { hits: { duration: number; videos: Record<string, { width: number; height: number }> }[] };
type GeminiAnswer = { candidates: { content: { parts: { text: string }[] } }[] };
type InworldAnswer = {
  timestampInfo: { wordAlignment: { words: string[]; wordStartTimeSeconds: number[]; wordEndTimeSeconds: number[] } };
};

function saved<T>(name: string): T {
  return JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), 'utf8'));
}

/** The list is written by hand as a whole shot list, until C9 builds lists. */
function savedList(): ShotList {
  const text = saved<ClaudeAnswer>('claude-list').content.find((block) => block.type === 'text')?.text;
  return ShotList.parse(JSON.parse(text ?? ''));
}

// The saved quick clip is checked in stages/script.test.ts, by the stage that reads it.
test("Claude's saved list is a valid shot list that only uses saved places", () => {
  const placeIds = new Set(saved<{ places: Place[] }>('places').places.map((place) => place.overtureId));
  const list = savedList();
  assert.equal(list.format, 'list');
  for (const { placeId } of list.segments) assert.ok(placeId === null || placeIds.has(placeId), `no place ${placeId}`);
});

test('the saved Pixabay search has a clip too short to use, and a tall and a wide one that fit', () => {
  const { hits } = saved<PixabayAnswer>('pixabay-search');
  assert.ok(hits.some((hit) => hit.duration < 4));
  const usable = hits.filter((hit) => hit.duration >= 10);
  // A wide clip is cropped to 9:16, so its file must be 1920 tall to stay sharp.
  for (const hit of usable) assert.ok(Object.values(hit.videos).some((file) => file.width >= 1080 && file.height >= 1920));
  assert.ok(usable.some(({ videos }) => videos.large.height > videos.large.width));
  assert.ok(usable.some(({ videos }) => videos.large.width > videos.large.height));
});

test('the saved footage checks hold one pass and one fail', () => {
  const check = (name: string) => JSON.parse(saved<GeminiAnswer>(name).candidates[0].content.parts[0].text);
  const good = { showsShot: true, couldBeCity: true, logos: false, children: false, clearFaces: false, looksAiMade: false };
  assert.partialDeepStrictEqual(check('gemini-check-pass'), good);
  assert.throws(() => assert.partialDeepStrictEqual(check('gemini-check-fail'), good));
});

test('the saved voice reads the saved list, word for word and in order', () => {
  const { words, wordStartTimeSeconds: starts, wordEndTimeSeconds: ends } =
    saved<InworldAnswer>('inworld-voice').timestampInfo.wordAlignment;
  assert.equal(words.join(''), savedList().segments.map((segment) => segment.voice).join(' '));
  assert.equal(starts.length, words.length);
  assert.equal(ends.length, words.length);
  words.forEach((word, i) => assert.ok(starts[i] < ends[i] && (i === 0 || starts[i] >= ends[i - 1]), `"${word}" is out of order`));
});
