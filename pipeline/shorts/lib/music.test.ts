import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { saveJson } from './files.ts';
import { chooseTrack, moodProblems, MOODS, moodsFor, moodsToOffer, readTracks, trackFor, type Mood } from './music.ts';

const tracks = readTracks();

/** A work folder, and a music folder with stand-ins for the tracks of these moods. */
function setUp(moods: readonly Mood[] = MOODS) {
  const workFolder = mkdtempSync(join(tmpdir(), 'music-'));
  const musicFolder = join(workFolder, 'music');
  mkdirSync(musicFolder);
  for (const { file, mood } of tracks) if (moods.includes(mood)) writeFileSync(join(musicFolder, file), 'music');
  return { workFolder, musicFolder };
}

test('every mood has a track, and no track is listed twice', () => {
  for (const mood of MOODS) assert.ok(tracks.some((track) => track.mood === mood), mood);
  for (const key of ['file', 'url'] as const) assert.equal(new Set(tracks.map((track) => track[key])).size, tracks.length);
});

test('a topic only gets the moods that suit it', () => {
  for (const [topic, moods] of [
    ['Temples at sunrise', 'calm'],
    ['Skyline at night', 'calm,dreamy'],
    ['Sunset from a rooftop', 'dreamy'],
    ['Night market street food', 'upbeat'],
    ['Drone shots of the mountains', 'epic'],
    ['Mountain temple', 'calm,epic'],
    // Nothing on the list, so Claude decides.
    ['Autumn walk', 'calm,dreamy,upbeat,epic'],
    ['skyline', 'calm,dreamy,upbeat,epic'],
    // Whatever else is in it, a beach or an island is never calm or dreamy.
    ['Beach', 'upbeat,epic'],
    ['Sunset on the beaches', 'upbeat,epic'],
    ['Island temple at sunrise', 'upbeat,epic'],
  ]) assert.equal(moodsFor(topic).join(), moods, topic);
});

test('a beach in the shots rules out calm and dreamy, even if the topic had none', () => {
  for (const mood of ['calm', 'dreamy'] as const) {
    assert.match(moodProblems(mood, ['A wide view', 'Waves on a Beach.']).join(), /never calm or dreamy/);
    assert.deepEqual(moodProblems(mood, ['A quiet street']), []);
  }
  for (const mood of ['upbeat', 'epic'] as const) assert.deepEqual(moodProblems(mood, ['Waves on a beach']), []);
});

test('only moods with music on this computer are offered, and a mood without any says what to do', () => {
  const { musicFolder } = setUp(['calm', 'epic']);
  assert.deepEqual(moodsToOffer({ topic: 'Skyline at night' }, musicFolder), ['calm']);
  assert.deepEqual(moodsToOffer({ topic: 'Autumn walk' }, musicFolder), ['calm', 'epic']);
  // A person's choice wins, even for a beach.
  assert.deepEqual(moodsToOffer({ topic: 'Beach', mood: 'calm' }, musicFolder), ['calm']);
  assert.throws(() => moodsToOffer({ topic: 'Sunset' }, musicFolder), /needs a track that is dreamy.*Download one of these[^]*pixabay\.com/);
  assert.throws(() => moodsToOffer({ topic: 'Beach' }, setUp(['calm']).musicFolder), /upbeat or epic/);
  assert.throws(() => moodsToOffer({ topic: 'Temple', mood: 'upbeat' }, musicFolder), /needs a track that is upbeat/);
});

test('a short gets a track with its mood, not the one the last short got, and keeps it', () => {
  const folders = setUp();
  let last = '';
  const first = trackFor('short-0', 'epic', folders);
  for (let i = 0; i < 20; i += 1) {
    const track = trackFor(`short-${i}`, 'epic', folders);
    assert.equal(track.mood, 'epic');
    assert.notEqual(track.file, last);
    last = track.file;
  }
  assert.equal(trackFor('short-0', 'epic', folders).file, first.file);
  // Asking again for an old short doesn't make it the last one.
  assert.notEqual(trackFor('short-20', 'epic', folders).file, last);
});

test('the only track of a mood is used again', () => {
  const folders = setUp([]);
  const only = tracks.find(({ mood }) => mood === 'dreamy')!;
  writeFileSync(join(folders.musicFolder, only.file), 'music');
  for (const id of ['one', 'two']) assert.equal(trackFor(id, 'dreamy', folders).file, only.file);
});

test('a kept track that is missing stops, and one whose mood was corrected is replaced', () => {
  const { workFolder } = setUp();
  const calm = tracks.find(({ mood }) => mood === 'calm')!;
  saveJson(join(workFolder, 'used-tracks.json'), [{ shortId: 'one', file: calm.file }]);
  assert.throws(() => trackFor('one', 'calm', { workFolder, musicFolder: setUp([]).musicFolder }), /is missing.*Download it/);
  assert.equal(trackFor('one', 'epic', { workFolder, musicFolder: setUp().musicFolder }).mood, 'epic');
});

test('a short from before moods keeps its track', () => {
  // The three tracks there were, in the same order, and a real short that got the first.
  const id = 'manhattan-skyline-from-above-in-daylight-20261228';
  assert.equal(trackFor(id, null, setUp()).file, 'andriig-calm-calm-music-632887.mp3');
});

test('different shorts use every track of a mood', () => {
  const calm = tracks.filter(({ mood }) => mood === 'calm');
  assert.equal(new Set(Array.from({ length: 30 }, (_, i) => chooseTrack(calm, `short-${i}`).file)).size, calm.length);
});
