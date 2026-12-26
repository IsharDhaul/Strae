// Checks that the saved answers in fixtures/ agree with each other and with the shot list format,
// so a stage's test can trust them. It does not show that the real services answer this way.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import type { Place } from '../places/clean.ts';
import { ShotList } from './schema.ts';

type ClaudeAnswer = { content: { type: string; text?: string }[] };
type PexelsAnswer = { videos: { duration: number; video_files: { width: number; height: number }[] }[] };
type GeminiAnswer = { candidates: { content: { parts: { text: string }[] } }[] };
type InworldAnswer = {
  timestampInfo: { wordAlignment: { words: string[]; wordStartTimeSeconds: number[]; wordEndTimeSeconds: number[] } };
};

function saved<T>(name: string): T {
  return JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), 'utf8'));
}

function savedShotList(name: string): ShotList {
  const text = saved<ClaudeAnswer>(name).content.find((block) => block.type === 'text')?.text;
  return ShotList.parse(JSON.parse(text ?? ''));
}

test("Claude's saved answers are valid shot lists that only use saved places", () => {
  const placeIds = new Set(saved<{ places: Place[] }>('places').places.map((place) => place.overtureId));
  for (const format of ['quick', 'list']) {
    const shotList = savedShotList(`claude-${format}`);
    assert.equal(shotList.format, format);
    for (const { placeId } of shotList.segments) assert.ok(placeId === null || placeIds.has(placeId), `no place ${placeId}`);
  }
});

test('the saved Pexels search has a clip too short to use and tall ones that fit', () => {
  const { videos } = saved<PexelsAnswer>('pexels-search');
  assert.ok(videos.some((video) => video.duration < 4));
  const usable = videos.filter((video) => video.duration >= 10);
  assert.ok(usable.length >= 2);
  for (const video of usable) assert.ok(video.video_files.some((file) => file.width === 1080 && file.height === 1920));
});

test('the saved footage checks hold one pass and one fail', () => {
  const check = (name: string) => JSON.parse(saved<GeminiAnswer>(name).candidates[0].content.parts[0].text);
  const good = { showsShot: true, couldBeCity: true, logos: false, children: false, clearFaces: false };
  assert.partialDeepStrictEqual(check('gemini-check-pass'), good);
  assert.throws(() => assert.partialDeepStrictEqual(check('gemini-check-fail'), good));
});

test('the saved voice reads the saved list, word for word and in order', () => {
  const { words, wordStartTimeSeconds: starts, wordEndTimeSeconds: ends } =
    saved<InworldAnswer>('inworld-voice').timestampInfo.wordAlignment;
  assert.equal(words.join(''), savedShotList('claude-list').segments.map((segment) => segment.voice).join(' '));
  assert.equal(starts.length, words.length);
  assert.equal(ends.length, words.length);
  words.forEach((word, i) => assert.ok(starts[i] < ends[i] && (i === 0 || starts[i] >= ends[i - 1]), `"${word}" is out of order`));
});
