import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { runFfmpeg, runFfprobe, type RunFfmpeg, type RunFfprobe } from '../lib/ffmpeg.ts';
import { LimitReached, TopicDropped } from '../lib/errors.ts';
import { readJson, saveJson } from '../lib/files.ts';
import { readTracks } from '../lib/music.ts';
import { SAMPLE_AREA } from '../fixtures/sample-area.ts';
import { cityLabelFor } from '../lib/city-label.ts';
import { homeOf } from '../lib/other-place.ts';
import { timelineOf, wordsOver, type Wording } from '../lib/styles.ts';
import { runShort } from '../run.ts';
import type { ShotList } from '../schema.ts';
import {
  blackAndFrozenCheck, blankCheck, blockedCheck, BLOCKED, cityLabelCheck, endCardCheck, factsCheck, finalCheckStage, footageCheckedCheck, licenseCheck, likeness, moodCheck,
  loudnessCheck, placesCheck, recordsCheck, repeatCheck, sameShotsCheck, scriptShotsCheck, shapeCheck, sizeCheck, unprovenClips, valuesOf, wordmarkCheck, type Check, type FinalCheckResult,
} from './final-check.ts';
import type { CutResult } from './cut.ts';
import { QUESTIONS, STILL_GOOD_QUESTIONS, type FootageCheckResult } from './footage-check.ts';
import type { RenderResult } from './render.ts';
import type { Stage } from './stage.ts';

const ID = 'tower-20261228';
const PLACES = [{ id: 'esb', name: 'Empire State Building' }];
const FACTS = { width: 1080, height: 1920, fps: 30, frames: 240, startsAt: 0, isHdr: false, hasSound: true };
const tracks = readTracks();

const passes = ({ name, problems }: Check) => assert.deepEqual(problems, [], name);
const fails = ({ problems }: Check, why: RegExp) => assert.match(problems.join('; '), why);

/** The records of a short of two shots where nothing is wrong. */
function records() {
  const segment = { voice: null, query: 'tower', backupQuery: 'tower', mustShow: 'A tower', sourceUrl: null };
  const shotList: ShotList = {
    id: ID,
    format: 'quick',
    city: 'New York',
    title: 'A tower at dusk',
    segments: [
      { ...segment, screenText: 'Empire State Building at dusk', placeId: 'esb' },
      { ...segment, screenText: 'Stay a while', placeId: null },
    ],
  };
  const clip = (id: string) => ({
    source: 'pixabay' as const,
    credit: { id, author: 'Sample Author', url: `https://example.com/${id}` },
    license: 'https://example.com/license',
    seconds: 20,
    about: '',
    noAiTraining: false,
    file: { url: '', width: 1080, height: 1920, bytes: 1 },
  });
  const footage: FootageCheckResult = {
    shots: shotList.segments.map(({ screenText, placeId }, i) => ({ shot: i + 1, seconds: 3, clip: clip(String(i)), file: '', screenText, placeId })),
    checks: [0, 1].map((i) => ({ shot: i + 1, clip: `pixabay-${i}`, url: '', problems: [], placeConfirmed: i === 0, reason: '' })),
    leftOut: [],
    questions: QUESTIONS,
  };
  const render: RenderResult = {
    file: `${ID}.mp4`,
    frames: 240,
    loudness: -14,
    shown: footage.shots.map(({ screenText }, i) => ({ clip: `pixabay-${i}`, text: screenText })),
    credits: {
      footage: footage.shots.map((shot) => ({ ...shot.clip.credit, license: shot.clip.license })),
      music: `${tracks[0].title} by ${tracks[0].artist}`,
      hasAiVoice: false,
    },
    track: tracks[0],
  };
  const cut: CutResult = {
    shots: [1, 2].map((shot) => ({ clip: `pixabay-${shot - 1}`, file: `build/seg-0${shot}.mp4`, frames: 90 })),
    endCardFrames: 60,
    totalSeconds: 8,
  };
  return { shotList, footage, cut, render };
}

test('shape and length', () => {
  passes(shapeCheck(FACTS, 240));
  passes(shapeCheck({ ...FACTS, frames: 450 }, 450));
  fails(shapeCheck({ ...FACTS, width: 1920, height: 1080 }, 240), /1920 × 1080/);
  fails(shapeCheck({ ...FACTS, fps: 25 }, 240), /25 frames a second/);
  fails(shapeCheck({ ...FACTS, frames: 239 }, 239), /lasts 7.9/);
  fails(shapeCheck({ ...FACTS, frames: 451 }, 451), /lasts 15.0/);
  fails(shapeCheck(FACTS, 241), /240 frames instead of 241/);
  fails(shapeCheck({ ...FACTS, startsAt: 0.03 }, 240), /late/);
  fails(shapeCheck({ ...FACTS, isHdr: true }, 240), /HDR/);
  fails(shapeCheck({ ...FACTS, hasSound: false }, 240), /no sound/);
});

test('file size and loudness', () => {
  passes(sizeCheck(100_000_000));
  fails(sizeCheck(100_100_000), /100.1 MB/);
  fails(sizeCheck(0), /empty/);
  for (const loudness of [-14, -13, -15]) passes(loudnessCheck(loudness));
  for (const loudness of [-12.9, -15.1]) fails(loudnessCheck(loudness), /instead of about -14/);
});

test('black, frozen, blank and swapped pictures, and the end card', () => {
  passes(blackAndFrozenCheck({ black: [], frozen: [] }));
  fails(blackAndFrozenCheck({ black: ['3.5'], frozen: [] }), /black at 3.5 s/);
  fails(blackAndFrozenCheck({ black: [], frozen: ['1.2'] }), /frozen from 1.2 s/);
  passes(blankCheck([80, 4]));
  fails(blankCheck([80, 3]), /shot 2 has a frame of one flat color/);
  fails(blankCheck([Infinity - Infinity]), /shot 1/);
  for (const worst of [47, Infinity]) passes(sameShotsCheck({ worst, darkest: 0 }));
  for (const worst of [12, NaN]) fails(sameShotsCheck({ worst, darkest: 0 }), /not from the shots/);
  for (const darkest of [3, NaN]) fails(sameShotsCheck({ worst: 47, darkest }), /much darker/);
  assert.deepEqual(valuesOf('signalstats.YAVG=2.4e-05\nsignalstats.YAVG=7\n', 'YAVG', 2), [0.000024, 7]);
  // FFmpeg said nothing, or not about every frame.
  for (const said of ['', 'signalstats.YAVG=5']) assert.throws(() => valuesOf(said, 'YAVG', 2), /of 2 frames/);
  passes(endCardCheck({ middle: 220, around: 20 }));
  fails(endCardCheck({ middle: 20, around: 20 }), /wordmark is missing/);
  fails(endCardCheck({ middle: 220, around: 200 }), /something else/);
});

test('footage that was not checked, failed, or passed older questions', () => {
  const { footage } = records();
  passes(footageCheckedCheck(footage));
  fails(footageCheckedCheck({ ...footage, checks: footage.checks.slice(1) }), /shot 1 has no footage check/);
  const failed = footage.checks.map((one) => ({ ...one, problems: ['shows a logo or advert'] }));
  fails(footageCheckedCheck({ ...footage, checks: failed }), /shot 2 shows a logo or advert/);
  fails(footageCheckedCheck({ ...footage, questions: 'older' }), /older questions/);
  // Just as strict, so finished shorts still pass.
  for (const questions of STILL_GOOD_QUESTIONS) passes(footageCheckedCheck({ ...footage, questions }));
});

test('a video that was made from other clips or words than its records say', () => {
  const { footage, cut, render } = records();
  passes(recordsCheck(footage, cut, render));
  const [first, second] = footage.shots;
  // The place was not confirmed the second time, but the old video still names it.
  fails(recordsCheck({ ...footage, shots: [{ ...first, screenText: null, placeId: null }, second] }, cut, render), /shot 1 shows other words/);
  fails(recordsCheck({ ...footage, shots: [second, first] }, cut, render), /shot 1 is another clip/);
  fails(recordsCheck(footage, { ...cut, shots: [...cut.shots].reverse() }, render), /another clip/);
  fails(recordsCheck(footage, cut, { ...render, shown: render.shown.slice(1) }), /another number of shots/);
  const { shown: _, ...older } = render;
  fails(recordsCheck(footage, cut, older as RenderResult), /made before/);
});

/** The records of a switch where nothing is wrong. */
function switchRecords() {
  const { shotList, footage, cut, render } = records();
  const wording: Wording = { style: 'switch', notCity: 'Tokyo', city: 'New York' };
  const shots = Array.from({ length: 8 }, (_, i) => ({ ...footage.shots[0], shot: i + 1, clip: { ...footage.shots[0].clip, credit: { ...footage.shots[0].clip.credit, id: String(i) } }, screenText: null, placeId: null }));
  const timeline = timelineOf('switch', 8);
  const words = wordsOver(timeline, wording, shots.map(() => null));
  const pictures = timeline.pictures.map(({ shot }, i) => ({ clip: `pixabay-${shot}`, text: words[i] }));
  return {
    wording,
    list: { ...shotList, segments: shots.map(() => ({ ...shotList.segments[1], screenText: null })) } as ShotList,
    footage: { ...footage, shots } as FootageCheckResult,
    cut: { ...cut, endCardFrames: 0, shots: pictures.map((one, i) => ({ ...one, file: `${i}.mp4`, frames: 20 })) } as CutResult,
    render: { ...render, shown: pictures } as RenderResult,
  };
}

test('a switch shows the clips and words its style says, worked out again from the checked clips', () => {
  const { wording, footage, cut, render } = switchRecords();
  passes(recordsCheck(footage, cut, render, wording));
  const { shown } = render;
  const change = (at: number, to: object) => ({ ...render, shown: shown.map((one, i) => (i === at ? { ...one, ...to } : one)) });
  fails(recordsCheck(footage, cut, change(6, { text: 'Paris' }), wording), /picture 7 shows other words/);
  fails(recordsCheck(footage, cut, change(9, { clip: 'pixabay-99' }), wording), /picture 10 is another clip/);
  fails(recordsCheck(footage, cut, { ...render, shown: shown.slice(1) }, wording), /another number of pictures/);
  fails(recordsCheck(footage, { ...cut, shots: cut.shots.slice(1) }, render, wording), /another number of pictures/);
  // The city or the other place changed after the video was made.
  fails(recordsCheck(footage, cut, render, { ...wording, notCity: 'Paris' }), /picture 1 shows other words/);
});

test('a switch needs no words in its script, but only names a place from our own list', () => {
  const { wording, list, footage } = switchRecords();
  passes(factsCheck(list, footage, PLACES, wording));
  for (const notCity of ['Atlantis', 'New York', null]) fails(factsCheck(list, footage, PLACES, { ...wording, notCity }), /not on our list/);
  // Without a style, a video with no words still fails.
  fails(factsCheck(list, footage, PLACES), /no words/);
});

test('the small wordmark has to change the picture where it goes', () => {
  passes(wordmarkCheck({ changed: 180 }));
  for (const changed of [3, NaN]) fails(wordmarkCheck({ changed }), /wordmark is missing/);
});

test('a city label that was not saved, or has no proof', () => {
  const { footage: plain, render } = records();
  const home = homeOf(SAMPLE_AREA, 'New York');
  const [first, second] = plain.shots;
  const labeled = (about: string) => {
    const footage = {
      ...plain,
      shots: [first, { ...second, clip: { ...second.clip, about } }],
      checks: [{ ...plain.checks[0], citySeen: 'Empire State Building' }, plain.checks[1]],
    };
    return { ...footage, cityLabel: cityLabelFor(footage, home, []) };
  };
  const good = labeled('Skyline. New York');
  const checkWith = (footage: FootageCheckResult, cityLabel?: string | null) => cityLabelCheck(footage, { ...render, cityLabel }, home, []);
  passes(checkWith(good, 'New York'));
  passes(checkWith(labeled('Skyline'), null));
  // From before there was a label.
  passes(checkWith(plain));
  fails(checkWith(plain, 'New York'), /shows New York, and its record says none/);
  fails(checkWith(good), /shows no city/);
  fails(checkWith(good, 'Lisbon'), /shows Lisbon/);
  // The label and the video agree, but the clips no longer prove it.
  const lying = { ...labeled('Skyline'), cityLabel: good.cityLabel };
  fails(checkWith(lying, 'New York'), /only 1 of 2 clips is proven/);
  fails(checkWith({ ...good, checks: plain.checks }, 'New York'), /nothing proves that the first shot/);
  // Both clips have a proof, but not the one on record.
  const [seen, named] = good.cityLabel.proofs;
  fails(checkWith({ ...good, cityLabel: { ...good.cityLabel, proofs: [{ ...seen, seen: 'Big Ben' }, named] } }, 'New York'), /not of the clips/);
  // A clip that gained a second proof since is fine.
  passes(cityLabelCheck({ ...good, shots: [{ ...first, clip: { ...first.clip, about: 'Brooklyn Bridge' } }, good.shots[1]] }, { ...render, cityLabel: 'New York' }, home, ['Brooklyn Bridge']));
});

test('the slow reveal has its label on the last shot, which needs the proof', () => {
  const { footage: plain, render } = records();
  const home = homeOf(SAMPLE_AREA, 'New York');
  const short = (...proven: boolean[]) => {
    const shots = proven.map((is, i) => ({ ...plain.shots[1], shot: i + 1, clip: { ...plain.shots[1].clip, about: is ? 'Skyline. New York' : 'Skyline' } }));
    const footage = { ...plain, shots, checks: [] };
    return { ...footage, cityLabel: cityLabelFor(footage, home, [], true) };
  };
  const good = short(false, true, true);
  assert.deepEqual([good.cityLabel.text, good.cityLabel.onLast], ['New York', true]);
  passes(cityLabelCheck(good, { ...render, cityLabel: 'New York' }, home, []));
  const bad = short(true, true, false);
  assert.match(bad.cityLabel.reason, /nothing proves that the last shot/);
  fails(cityLabelCheck({ ...bad, cityLabel: { ...bad.cityLabel, text: 'New York' } }, { ...render, cityLabel: 'New York' }, home, []), /last shot/);
});

test('three clips need a proof for the first and one more, and those without one are listed to look at', () => {
  const { footage: plain, render } = records();
  const home = homeOf(SAMPLE_AREA, 'New York');
  const short = (...proven: boolean[]) => {
    const shots = proven.map((is, i) => ({ ...plain.shots[1], shot: i + 1, clip: { ...plain.shots[1].clip, credit: { id: String(i), author: 'Sample Author', url: `https://example.com/${i}` }, about: is ? 'Skyline. New York' : 'Skyline' } }));
    const footage = { ...plain, shots, checks: shots.map((_, i) => ({ ...plain.checks[1], shot: i + 1, clip: `pixabay-${i}` })) };
    return { ...footage, cityLabel: cityLabelFor(footage, home, []) };
  };
  const good = short(true, false, true);
  passes(cityLabelCheck(good, { ...render, cityLabel: 'New York' }, home, []));
  assert.deepEqual(unprovenClips(good, home, []), ['Shot 2, https://example.com/1: no proof that it is New York']);
  assert.deepEqual(unprovenClips(short(true, true, true), home, []), []);
  // The label on record is not believed if the clips don't earn it.
  for (const bad of [short(false, true, true), short(true, false, false)]) {
    fails(cityLabelCheck({ ...bad, cityLabel: { ...bad.cityLabel, text: 'New York' } }, { ...render, cityLabel: 'New York' }, home, []), /Make this short again/);
  }
  // A short from before the rule changed has no label on record, and still passes without one.
  passes(cityLabelCheck({ ...good, cityLabel: { ...good.cityLabel, text: null } }, { ...render, cityLabel: null }, home, []));
});

test('a clip that is used twice', () => {
  const { footage } = records();
  passes(repeatCheck(footage));
  fails(repeatCheck({ ...footage, shots: [footage.shots[0], footage.shots[0]] }), /pixabay-0 is used twice/);
});

test('a place that is not ours, not confirmed, or has lost its ID, and words that changed', () => {
  const { shotList, footage } = records();
  const ours = new Set(['esb']);
  const [first, second] = footage.shots;
  passes(placesCheck(shotList, footage, ours));
  // Not confirmed, so its words were dropped. That is fine.
  passes(placesCheck(shotList, { ...footage, shots: [{ ...first, screenText: null, placeId: null }, second] }, ours));
  fails(placesCheck(shotList, footage, new Set()), /not in our places/);
  fails(placesCheck(shotList, { ...footage, checks: footage.checks.map((one) => ({ ...one, placeConfirmed: false })) }, ours), /not confirmed/);
  fails(placesCheck(shotList, { ...footage, shots: [{ ...first, placeId: null }, second] }, ours), /lost the ID/);
  fails(placesCheck(shotList, { ...footage, shots: [first, { ...second, screenText: 'Other words' }] }, ours), /other words/);
});

test('a shot of the script that is missing without a reason, out of order or made up', () => {
  const { shotList, footage } = records();
  const [first, second] = footage.shots;
  const leftOut = [{ shot: 1, reason: 'no clip passed' }];
  passes(scriptShotsCheck(shotList, footage));
  passes(scriptShotsCheck(shotList, { ...footage, shots: [second], leftOut }));
  fails(scriptShotsCheck(shotList, { ...footage, shots: [second] }), /shot 1 is missing without a reason/);
  fails(scriptShotsCheck(shotList, { ...footage, shots: [second], leftOut: [{ shot: 1, reason: ' ' }] }), /without a reason/);
  fails(scriptShotsCheck(shotList, { ...footage, leftOut }), /also left out/);
  fails(scriptShotsCheck(shotList, { ...footage, shots: [second, first] }), /in order/);
  fails(scriptShotsCheck(shotList, { ...footage, shots: [first, second, { ...second, shot: 3 }] }), /in order/);
  fails(scriptShotsCheck(shotList, { ...footage, shots: [], leftOut }), /no shots/);
});

test('a shot after one that was left out is matched with its own line and its own last look', () => {
  const { shotList, footage } = records();
  const [first, second] = footage.shots;
  const later = { ...footage, shots: [second], leftOut: [{ shot: 1, reason: 'no clip passed' }] };
  for (const one of [placesCheck(shotList, later, new Set()), factsCheck(shotList, later, PLACES), footageCheckedCheck(later)]) passes(one);
  // Only the named shot is left. Its place was confirmed, so its words are enough.
  passes(factsCheck(shotList, { ...footage, shots: [first] }, PLACES));
  fails(factsCheck(shotList, { ...footage, shots: [{ ...first, screenText: null, placeId: null }] }, PLACES), /no words/);
  // The longer look found a logo that the first one missed.
  const longer = { ...footage.checks[1], problems: ['shows a logo or advert'] };
  fails(footageCheckedCheck({ ...later, checks: [...footage.checks, longer] }), /shot 2 shows a logo/);
});

test('a fact, a voice or a place without its ID', () => {
  const { shotList, footage } = records();
  passes(factsCheck(shotList, footage, PLACES));
  const withWords = (screenText: string) => ({ ...footage, shots: [footage.shots[0], { ...footage.shots[1], screenText }] });
  fails(factsCheck(shotList, withWords('Open until 9'), PLACES), /number/);
  fails(factsCheck(shotList, withWords('The oldest tower'), PLACES), /fact/);
  fails(factsCheck(shotList, withWords('Walk to Times Square'), PLACES), /without its placeId/);
  const spoken = { ...shotList, segments: shotList.segments.map((segment) => ({ ...segment, voice: 'Hello' })) };
  fails(factsCheck(spoken, footage, PLACES), /no voice/);
});

test('a clip or a track without a whole license record', () => {
  const { footage, render } = records();
  const { credits, track } = render;
  passes(licenseCheck(footage, render, tracks));
  const withCredit = (change: object) => ({ ...render, credits: { ...credits, footage: [{ ...credits.footage[0], ...change }, credits.footage[1]] } });
  for (const change of [{ license: '' }, { url: '' }, { author: ' ' }, { id: 'other' }]) {
    fails(licenseCheck(footage, withCredit(change), tracks), /shot 1 has no whole license/);
  }
  fails(licenseCheck(footage, { ...render, credits: { ...credits, footage: [...credits.footage, credits.footage[0]] } }, tracks), /not in the video/);
  fails(licenseCheck(footage, { ...render, track: { ...track, license: 'https://example.com' } }, tracks), /not in music.json/);
  fails(licenseCheck(footage, { ...render, track: { ...track, file: 'other.mp3' } }, tracks), /not in music.json/);
  fails(licenseCheck(footage, { ...render, credits: { ...credits, music: null } }, tracks), /music has no credit/);
});

test('music of another mood than the short', () => {
  const { render } = records();
  const { mood } = tracks[0];
  passes(moodCheck(mood, render, tracks));
  fails(moodCheck('epic', render, tracks), /the short is epic, and its music is calm/);
  fails(moodCheck(mood, { ...render, track: { ...render.track, file: 'other.mp3' } }, tracks), /not in music.json/);
});

test('a short that a person blocked', () => {
  passes(blockedCheck(null));
  fails(blockedCheck({ reason: 'Part of a logo' }), /Part of a logo/);
  fails(blockedCheck({}), /not for publishing/);
});

/** A rendered short on disk, with stand-ins for FFmpeg and FFprobe unless the real ones are given. */
function setUp(tools: { runFfmpeg?: RunFfmpeg; runFfprobe?: RunFfprobe } = {}) {
  const lines: string[] = [];
  const workFolder = mkdtempSync(join(tmpdir(), 'shorts-'));
  const folder = join(workFolder, ID);
  const placesFolder = join(workFolder, 'places');
  mkdirSync(join(folder, 'build'), { recursive: true });
  mkdirSync(placesFolder);
  const { shotList, footage, cut, render } = records();
  saveJson(join(placesFolder, 'sample.json'), { area: SAMPLE_AREA, places: [{ overtureId: 'esb', name: 'Empire State Building' }] });
  saveJson(join(folder, 'request.json'), { id: ID, format: 'quick', topic: 'Tower', city: 'New York', areaId: null });
  saveJson(join(folder, 'script.json'), { shotList, places: PLACES });
  saveJson(join(folder, 'footage-check.json'), footage);
  saveJson(join(folder, 'render.json'), render);
  const { shots } = cut;
  saveJson(join(folder, 'cut.json'), cut);
  const file = join(folder, render.file);
  for (const path of [file, ...shots.map((shot) => join(folder, shot.file))]) writeFileSync(path, 'a video');

  const light = (low: number, high: number) => `lavfi.signalstats.YLOW=${low}\nlavfi.signalstats.YHIGH=${high}\nlavfi.signalstats.YMAX=${high}\n`;
  const setup = {
    workFolder,
    placesFolder,
    env: { SHORTS_MAX_USD_PER_SHORT: '0.50' },
    log: (line: string) => void lines.push(line),
    now: new Date(),
    fetch: (() => assert.fail('The final check needs no internet')) as typeof fetch,
    runFfmpeg: (async (args) => {
      const all = args.join(' ');
      if (all.includes('loudnorm')) return '{"input_i":"-14.1","input_tp":"-2","input_lra":"4","input_thresh":"-24","target_offset":"0"}';
      if (all.includes('psnr')) return `PSNR y:50 average:50.1 min:45.2 max:60\n${'lavfi.signalstats.YAVG=0.1\n'.repeat(180)}`;
      if (all.includes('blackdetect')) return 'lavfi.signalstats.YAVG=90\n'.repeat(180);
      if (all.includes('crop=1080:700')) return light(10, 20);
      return light(20, 220).repeat(all.includes('crop=500') ? 1 : 90);
    }) as RunFfmpeg,
    runFfprobe: (async () =>
      JSON.stringify({
        streams: [{ codec_type: 'video', width: 1080, height: 1920, avg_frame_rate: '30/1', nb_read_frames: '240' }, { codec_type: 'audio' }],
      })) as RunFfprobe,
    ...tools,
  };
  return {
    folder, file, lines,
    segments: shots.map((shot) => join(folder, shot.file)),
    run: (stages: Stage[] = [finalCheckStage]) => runShort(['--resume', ID], setup, stages),
    passed: () => existsSync(join(folder, 'final-check.json')),
    checks: () => readJson<FinalCheckResult>(join(folder, existsSync(join(folder, 'final-check.json')) ? 'final-check.json' : 'held-back.json')).checks,
  };
}
const failedIn = (checks: Check[]) => checks.filter(({ problems }) => problems.length > 0).map(({ name }) => name);

test('a short that fails is held back with every reason, and passes once it is fixed', async () => {
  const { run, folder, passed, checks } = setUp();
  saveJson(join(folder, BLOCKED), { reason: 'Part of a logo' });
  const { footage } = records();
  saveJson(join(folder, 'footage-check.json'), { ...footage, questions: undefined });
  await assert.rejects(run(), /held back. It failed: Footage was checked, Not blocked by a person/);
  assert.equal(passed(), false);
  assert.equal(checks().length, 17);
  assert.deepEqual(failedIn(checks()), ['Footage was checked', 'Not blocked by a person']);

  saveJson(join(folder, 'footage-check.json'), footage);
  await assert.rejects(run(), /It failed: Not blocked by a person\./);
  for (const text of ['null', '', 'not JSON']) {
    writeFileSync(join(folder, BLOCKED), text);
    await assert.rejects(run(), /It failed: Not blocked by a person\./, text);
  }
  rmSync(join(folder, BLOCKED));
  await run();
  assert.equal(passed(), true);
  assert.equal(existsSync(join(folder, 'held-back.json')), false);

  // Blocked after it had passed.
  saveJson(join(folder, BLOCKED), { reason: 'Part of a logo' });
  await assert.rejects(run(), /Not blocked by a person/);
  assert.equal(passed(), false);
});

test('a short from before shots could be left out still passes', async () => {
  const { run, folder, passed } = setUp();
  const { leftOut: _, shots, ...older } = records().footage;
  saveJson(join(folder, 'footage-check.json'), { ...older, shots: shots.map(({ shot: _number, ...rest }) => rest) });
  await run();
  assert.equal(passed(), true);
});

test('a finished short still passes when its area is unchecked, or a place of it was taken out since', async () => {
  const { run, folder, passed } = setUp();
  await run();
  assert.equal(passed(), true);

  const checked = join(folder, '..', 'places', 'checked');
  mkdirSync(checked);
  saveJson(join(checked, 'sample.json'), { area: SAMPLE_AREA, places: [] });
  await run();
  assert.equal(passed(), true);
});

test('every run ends with the clips to check by eye, also when the short is held back', async () => {
  const { run, folder, lines } = setUp();
  await run();
  const [first, second] = [0, 1].map((i) => `Shot ${i + 1}, https://example.com/${i}: no proof that it is New York`);
  assert.ok(lines.includes(`Check by eye:\n  - ${first}\n  - ${second}`));
  assert.deepEqual(readJson<FinalCheckResult>(join(folder, 'final-check.json')).lookAt, [first, second]);
  assert.ok(!lines.some((line) => /could have one now/.test(line)));

  // Both clips have a proof now, and the video was made without a label.
  const { footage } = records();
  saveJson(join(folder, 'footage-check.json'), { ...footage, shots: footage.shots.map((shot) => ({ ...shot, clip: { ...shot.clip, about: 'Skyline. New York' } })) });
  await run();
  assert.ok(lines.includes('Check by eye: every clip has a proof of the city.'));
  assert.equal(lines.filter((line) => /could have one now/.test(line)).length, 1);

  saveJson(join(folder, 'footage-check.json'), footage);
  saveJson(join(folder, BLOCKED), { reason: 'Part of a logo' });
  await assert.rejects(run(), /held back/);
  assert.deepEqual(readJson<FinalCheckResult>(join(folder, 'held-back.json')).lookAt, [first, second]);
});

test('no check passes when FFmpeg says nothing, and the rest are still reported', async () => {
  const { run, checks } = setUp({
    runFfmpeg: async () => '',
    runFfprobe: async () => '',
  });
  await assert.rejects(run(), /held back/);
  assert.equal(checks().length, 17);
  assert.deepEqual(failedIn(checks()), ['Shape and length', 'Loudness', 'Black or frozen picture', 'Blank picture', 'Same shots as were cut', 'End card']);
});

test('an old pass does not outlive a run that drops the topic or stops early', async () => {
  for (const error of [new TopicDropped('No clip passed'), new LimitReached('Gemini says stop')]) {
    const { run, passed } = setUp();
    await run();
    assert.equal(passed(), true);
    const failing: Stage = { name: 'again', run: () => Promise.reject(error) };
    await assert.rejects(run([failing, finalCheckStage]), error);
    assert.equal(passed(), false);
  }
});

const hasFfmpeg = ['ffmpeg', 'ffprobe'].every((tool) => spawnSync(tool, ['-version']).status === 0);
test('real videos: a good one passes, and a broken one fails for what is wrong with it', { skip: hasFfmpeg ? false : 'FFmpeg is not installed here' }, async () => {
  const encode = ['-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p'];
  const moving = (start: number) => `testsrc=size=1080x1920:rate=30:duration=${start + 3},trim=start=${start},setpts=PTS-STARTPTS`;
  const flat = (color: string, seconds: number) => `color=${color}:size=1080x1920:rate=30:duration=${seconds}`;
  const endCard = `${flat('0x0b0c0e', 2)},drawbox=x=400:y=900:w=280:h=120:color=white:t=fill`;

  const build = async (cuts: string[], shown: string[], end: string, volume: number | null) => {
    const short = setUp({ runFfmpeg, runFfprobe });
    await Promise.all(cuts.map((source, i) => runFfmpeg(['-f', 'lavfi', '-i', source, ...encode, short.segments[i]])));
    const pictures = [...shown, end].flatMap((source) => ['-f', 'lavfi', '-i', source]);
    const sound = volume === null ? [] : ['-f', 'lavfi', '-i', `sine=frequency=440:duration=8,volume=${volume}dB`];
    const withSound = volume === null ? [] : ['-map', '3:a', '-c:a', 'aac'];
    await runFfmpeg([...pictures, ...sound, '-filter_complex', '[0:v][1:v][2:v]concat=n=3:v=1[v]', '-map', '[v]', ...withSound, ...encode, short.file]);
    return short;
  };
  // A sine is about -21 LUFS on its own.
  const [good, bad, covered, silent, soundless] = await Promise.all([
    build([moving(0), moving(3)], [moving(0), moving(3)], endCard, 7),
    // The first shot is one gray, and the second turned black in the finished video.
    build([flat('gray', 3), moving(3)], [flat('gray', 3), flat('black', 3)], flat('0x0b0c0e', 2), -20),
    // Most of the picture is black for less than a second, below the part where no words go.
    build([moving(0), moving(3)], [`${moving(0)},drawbox=y=500:h=1420:color=black:t=fill:enable='between(t,1,1.8)'`, moving(3)], endCard, 7),
    build([moving(0), moving(3)], [moving(0), moving(3)], endCard, -200),
    build([moving(0), moving(3)], [moving(0), moving(3)], endCard, null),
  ]);
  await Promise.all([good.run(), ...[bad, covered, silent, soundless].map((short) => assert.rejects(short.run(), /held back/))]);
  assert.deepEqual(failedIn(covered.checks()), ['Same shots as were cut']);
  assert.deepEqual(failedIn(silent.checks()), ['Loudness']);
  assert.deepEqual(failedIn(soundless.checks()), ['Shape and length', 'Loudness']);
  assert.deepEqual(failedIn(good.checks()), []);
  assert.deepEqual(failedIn(bad.checks()), ['Loudness', 'Black or frozen picture', 'Blank picture', 'Same shots as were cut', 'End card']);
  const stills = bad.checks().find(({ name }) => name === 'Black or frozen picture')!.problems.join();
  assert.match(stills, /black at 3/);
  assert.match(stills, /frozen from 0/);
});

test('many short pictures are compared frame by frame, and one wrong picture is found', { skip: hasFfmpeg ? false : 'FFmpeg is not installed here' }, async () => {
  const folder = mkdtempSync(join(tmpdir(), 'shorts-'));
  const encode = ['-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p'];
  // Lengths a cut on the music gives, which are not round in seconds.
  const lengths = [54, 30, 21, 24, 30, 22, 23, 30, 24, 60];
  const files = lengths.map((_, i) => join(folder, `${i}.mp4`));
  await Promise.all(lengths.map((frames, i) => runFfmpeg(['-f', 'lavfi', '-i', `testsrc=size=1080x1920:rate=30,hue=h=${i * 36}`, '-frames:v', String(frames), ...encode, files[i]])));
  const joined = join(folder, 'joined.mp4');
  await runFfmpeg([...files.flatMap((file) => ['-i', file]), '-filter_complex', `concat=n=${files.length}:v=1,fps=30[v]`, '-map', '[v]', ...encode, joined]);
  const total = lengths.reduce((sum, one) => sum + one, 0);
  passes(sameShotsCheck(await likeness(runFfmpeg, joined, files, total)));
  // Two pictures of the same length have changed places.
  const swapped = files.map((file, i) => (i === 3 ? files[8] : i === 8 ? files[3] : file));
  fails(sameShotsCheck(await likeness(runFfmpeg, joined, swapped, total)), /not from the shots/);
});
