import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { footageCheck } from '../config.ts';
import { samplePlaces } from '../fixtures/sample-area.ts';
import { ClipUnavailable, ShortsError } from '../lib/errors.ts';
import { CLOSE_UPS, frameTimes, runFfmpeg, saveCloseUps, saveFrames } from '../lib/ffmpeg.ts';
import { fileExists, readJson, saveJson } from '../lib/files.ts';
import { jsonOf, type GeminiAnswer } from '../lib/gemini.ts';
import { markUsed } from '../lib/used-clips.ts';
import { logoRequest } from '../prompts/footage-check.ts';
import { runShort } from '../run.ts';
import { citySeenIn, footageCheckStage, LogoCheck, problemsOf, QUESTION_PARTS, QUESTIONS, Verdict, type FootageCheckResult } from './footage-check.ts';

const KEY = 'fake-key-for-tests';
const ID = 'tower-20261228';
const AUTHOR = 'Sample Author';
const saved = (name: string) => readJson<GeminiAnswer>(join(import.meta.dirname, `../fixtures/${name}.json`));
const verdictIn = (name: string) => Verdict.parse(jsonOf(saved(name)));
const logosIn = (name: string) => LogoCheck.parse(jsonOf(saved(name)));
// A real clip that shows the place, and a real one of street traffic with a logo in it.
const PASS = verdictIn('gemini-check-pass');
const FAIL = verdictIn('gemini-check-fail');

type Reply = () => Response;
const says = (change: Partial<Verdict> = {}): Reply => () =>
  Response.json({
    ...saved('gemini-check-pass'),
    steps: [{ type: 'model_output', content: [{ type: 'text', text: JSON.stringify({ ...PASS, ...change }) }] }],
  });
const failed = (status: number, body: unknown = `Error for key ${KEY}`): Reply => () => new Response(JSON.stringify(body), { status });
const WRONG = { showsShot: false };
// Real answers: a plain skyline, and a street with an advert and part of a sign.
const noLogo: Reply = () => Response.json(saved('gemini-logos-pass'));
const hasLogo: Reply = () => Response.json(saved('gemini-logos-fail'));

const clip = (id: string, seconds = 20) => ({
  source: 'pixabay',
  credit: { id, author: AUTHOR, url: `https://example.com/${id}` },
  license: 'x',
  seconds,
  about: '',
  noAiTraining: id === 'n',
  file: { url: `https://cdn.example.com/${id}.mp4`, width: 1080, height: 1920, bytes: 1 },
});

/** A short with its footage found, and stand-ins for Gemini, Pixabay and FFmpeg. Each shot lists its clips' IDs. */
function setUp({ shots = ['abcd'], named = true, replies = [] as Reply[], closeUps = [] as Reply[], gone = '', unreadable = '', geminiGapMs = 0, seconds = 4, clipSeconds = 20, chosen = [] as string[], abouts = {} as Record<string, string> } = {}) {
  const workFolder = mkdtempSync(join(tmpdir(), 'shorts-'));
  const folder = join(workFolder, ID);
  mkdirSync(join(folder, 'raw'), { recursive: true });
  const segment = { screenText: named ? 'Empire State Building at dusk' : 'Stay a while', mustShow: 'A tower at dusk', placeId: named ? 'esb' : null };
  saveJson(join(folder, 'request.json'), { id: ID, format: 'quick', topic: 'Tower', city: 'New York', areaId: null });
  saveJson(join(folder, 'script.json'), {
    shotList: { segments: shots.map((_, i) => ({ ...segment, clips: [...(chosen[i] ?? '')].map((id) => `pixabay-${id}`) })) },
    places: [{ id: 'esb', name: 'Empire State Building' }],
  });
  saveJson(join(folder, 'footage.json'), {
    shots: shots.map((ids) => ({ seconds, clip: { ...clip(ids[0], clipSeconds), about: abouts[ids[0]] ?? '' }, file: '', options: [...ids].map((id) => ({ ...clip(id, clipSeconds), about: abouts[id] ?? '' })) })),
  });
  const asked: { headers: Record<string, string>; body: string }[] = [];
  const askedCloseUp: typeof asked = [];
  const frameTimesUsed: string[] = [];
  const lines: string[] = [];
  const setup = {
    workFolder,
    placesFolder: samplePlaces(workFolder),
    env: { GEMINI_API_KEY: KEY, SHORTS_MAX_USD_PER_SHORT: '0.50' },
    log: (line: string) => void lines.push(line),
    retryWaitMs: 0,
    geminiGapMs,
    now: new Date(),
    runFfmpeg: async (args: string[]) => {
      frameTimesUsed.push(args[args.indexOf('-ss') + 1]);
      if (unreadable && args.some((arg) => arg.endsWith(`-${unreadable}.mp4`))) throw new ClipUnavailable('FFmpeg could not read this video');
      const file = args.at(-1)!;
      for (const part of file.includes('%d') ? [1, 2, 3, 4] : ['']) writeFileSync(file.replace('%d', String(part)), 'a picture');
      return '';
    },
    fetch: (async (address, options) => {
      const url = String(address);
      if (url.startsWith('https://cdn.example.com/')) {
        if (gone && url.endsWith(`/${gone}.mp4`)) return new Response('', { status: 404 });
        return new Response('a video', { headers: { 'content-type': 'video/mp4' } });
      }
      const request = { headers: options!.headers as Record<string, string>, body: String(options!.body) };
      // The two questions are told apart by what they ask for.
      if (request.body.includes('"showsShot"')) {
        asked.push(request);
        return (replies.shift() ?? says())();
      }
      askedCloseUp.push(request);
      return (closeUps.shift() ?? noLogo)();
    }) as typeof fetch,
  };
  return {
    setup, asked, askedCloseUp, frameTimesUsed, lines, folder, workFolder,
    run: () => runShort(['--resume', ID], setup, [footageCheckStage]),
    result: () => readJson<FootageCheckResult>(join(folder, 'footage-check.json')),
  };
}
const idsOf = ({ shots }: FootageCheckResult) => shots.map(({ clip: { credit } }) => credit.id).join('');

test('the two real answers are read as one pass and one fail', () => {
  assert.deepEqual(problemsOf(PASS), { problems: [], wrongForAll: false });
  assert.equal(PASS.confirmsPlace, true);
  assert.deepEqual(problemsOf(FAIL).problems, ['does not show what the shot needs', 'shows a logo or advert']);
});

test('a logo that only shows up close rejects the clip', async () => {
  assert.equal(logosIn('gemini-logos-pass').logos, false);
  assert.equal(logosIn('gemini-logos-fail').logos, true);
  const { run, result, asked, askedCloseUp } = setUp({ closeUps: [hasLogo] });
  await run();
  assert.equal(idsOf(result()), 'b');
  assert.deepEqual(result().checks.map(({ problems }) => problems), [['shows a logo or advert'], []]);
  assert.equal(result().questions, QUESTIONS);
  assert.deepEqual([asked.length, askedCloseUp.length], [2, 2]);
  const { input, store } = JSON.parse(askedCloseUp[0].body);
  assert.equal(input.filter(({ type }: { type: string }) => type === 'image').length, 12);
  assert.equal(store, false);
  assert.ok(!askedCloseUp[0].body.includes(AUTHOR) && !askedCloseUp[0].body.includes(KEY));
});

test('everything Gemini is asked is part of the questions we remember', async () => {
  const { run, asked, askedCloseUp } = setUp();
  await run();
  for (const { body } of [asked[0], askedCloseUp[0]]) {
    const { system_instruction: rules, model } = JSON.parse(body);
    for (const part of [rules, model]) assert.ok(QUESTION_PARTS.includes(part), String(part).slice(0, 80));
  }
  const all = QUESTION_PARTS.join('\n');
  for (const part of [logoRequest, footageCheck.thinking, String(footageCheck.frameWidth), CLOSE_UPS, '"signs"', '"showsShot"']) assert.ok(all.includes(part), part);
});

test('a clip that already failed gets no closer look, which saves a call', async () => {
  const { run, askedCloseUp } = setUp({ replies: [says(WRONG)] });
  await run();
  assert.equal(askedCloseUp.length, 1);
});

test('each reason alone rejects a clip, and only what the shot needs depends on the shot', () => {
  for (const change of [{ couldBeCity: false }, { logos: true }, { children: true }, { clearFaces: true }, { looksAiMade: true }]) {
    const { problems, wrongForAll } = problemsOf({ ...PASS, ...change });
    assert.equal(problems.length, 1, JSON.stringify(change));
    assert.equal(wrongForAll, true);
  }
  assert.deepEqual(problemsOf({ ...PASS, ...WRONG }), { problems: ['does not show what the shot needs'], wrongForAll: false });
});

test('a confirmed clip keeps the words that name the place', async () => {
  const { run, result, asked, workFolder } = setUp();
  await run();
  const [shot] = result().shots;
  assert.equal(shot.screenText, 'Empire State Building at dusk');
  assert.equal(shot.placeId, 'esb');
  assert.equal(shot.file, join('raw', 'pixabay-a.mp4'));
  assert.equal(asked.length, 1);
  assert.deepEqual(readJson<{ clip: string }[]>(join(workFolder, 'used-clips.json')).map((used) => used.clip), ['pixabay-a']);
});

test('the clips are marked as used even if a later stage fails, or the run stopped before marking them', async () => {
  const { setup, run, workFolder } = setUp();
  const broken = { name: 'later', run: () => Promise.reject(new ShortsError('It broke')) };
  await assert.rejects(runShort(['--resume', ID], setup, [footageCheckStage, broken]), /It broke/);
  const ledger = join(workFolder, 'used-clips.json');
  const marked = () => readJson<{ clip: string }[]>(ledger).map((used) => used.clip);
  assert.deepEqual(marked(), ['pixabay-a']);
  rmSync(ledger);
  await run();
  assert.deepEqual(marked(), ['pixabay-a']);
});

test('a clip that fails is replaced by the next, and both are on record', async () => {
  const { run, result } = setUp({ replies: [says(WRONG)] });
  await run();
  assert.equal(idsOf(result()), 'b');
  assert.deepEqual(result().checks.map(({ problems }) => problems.length), [1, 0]);
});

test('a place that no clip confirms loses its words, and the first clip that fits is used', async () => {
  const unsure = says({ confirmsPlace: false });
  const { run, result } = setUp({ replies: [says(WRONG), unsure, unsure] });
  await run();
  assert.equal(idsOf(result()), 'b');
  assert.equal(result().shots[0].screenText, null);
  assert.equal(result().shots[0].placeId, null);
});

test('a later clip that confirms the place is better than an earlier one that only fits', async () => {
  const { run, result } = setUp({ replies: [says({ confirmsPlace: false })] });
  await run();
  assert.equal(idsOf(result()), 'b');
  assert.equal(result().shots[0].placeId, 'esb');
});

test('a shot that names no place needs no confirmation and keeps its words', async () => {
  const { run, result, asked } = setUp({ named: false, replies: [says({ confirmsPlace: false })] });
  await run();
  assert.equal(result().shots[0].screenText, 'Stay a while');
  assert.match(asked[0].body, /Exact place to confirm: none/);
});

test('a clip whose text names another country is skipped before Gemini is asked, and one of our city is not', async () => {
  const { run, result, asked, lines } = setUp({ shots: ['abc'], abouts: { a: 'Black sand beach. beach, Costa Rica', b: 'Two towers. New York, Tokyo' } });
  await run();
  assert.equal(idsOf(result()), 'b');
  assert.equal(asked.length, 1);
  assert.ok(lines.some((line) => /skipped https:\/\/example.com\/a,/.test(line)));
});

const unseen = { recognizesCity: false, cityClue: '' };
const wrong = says(WRONG);
const threeWrong = [wrong, wrong, wrong];
const NEW_YORK = 'Skyline. New York, night';
test('the city label needs a proof for the first shot and for more than half of the clips', async () => {
  const labelOf = async (proven: boolean[]) => {
    const ids = ['a', 'b', 'c'].slice(0, proven.length);
    const { run, result, lines } = setUp({ shots: ids, seconds: 3.5, named: false, replies: proven.map((is) => says(is ? {} : unseen)) });
    await run();
    return { ...result().cityLabel!, line: lines.find((one) => one.startsWith('City label:'))! };
  };
  for (const proven of [[true, true], [true, true, false], [true, false, true], [true, true, true]]) assert.equal((await labelOf(proven)).text, 'New York', String(proven));
  // Half is not more than half.
  for (const proven of [[true, false], [true, false, false]]) {
    const { text, reason, line } = await labelOf(proven);
    assert.equal(text, null, String(proven));
    assert.match(reason, /only 1 of \d clips is proven/);
    assert.match(line, /^City label: none, because only 1 of/);
  }
  for (const proven of [[false, true, true], [false, true], [false, false, false]]) {
    const { text, reason } = await labelOf(proven);
    assert.equal(text, null, String(proven));
    assert.match(reason, /nothing proves that the first shot/);
  }
});

test('either proof is enough, and each clip says which it has', async () => {
  const { run, result } = setUp({ shots: ['a', 'b'], named: false, replies: [says(), says(unseen)], abouts: { b: NEW_YORK } });
  await run();
  assert.equal(result().cityLabel!.text, 'New York');
  assert.deepEqual(result().cityLabel!.proofs, [
    { shot: 1, clip: 'pixabay-a', seen: 'Empire State Building', text: null },
    { shot: 2, clip: 'pixabay-b', seen: null, text: 'New York' },
  ]);
});

test('the first shot in the video counts, even if it is the second of the script', async () => {
  const { run, result } = setUp({ shots: ['a', 'b', 'c'], seconds: 3.5, named: false, replies: [says(WRONG), says(), says()] });
  await run();
  assert.deepEqual(result().shots.map(({ shot }) => shot), [2, 3]);
  assert.equal(result().cityLabel!.text, 'New York');
});

test('a clip that could not be the city is rejected, even if its text names the city', async () => {
  const { run, result } = setUp({ shots: ['ab'], named: false, replies: [says({ ...unseen, couldBeCity: false })], abouts: { a: NEW_YORK } });
  await run();
  assert.equal(idsOf(result()), 'b');
  assert.deepEqual(result().checks[0].problems, ['could not be this city']);
});

test("among Claude's choices for a shot, one whose text names the city goes first", async () => {
  const options = { shots: ['abcd'], named: false, replies: [says(unseen)], abouts: { c: NEW_YORK, d: NEW_YORK } };
  const listed = setUp({ ...options, chosen: ['abc'] });
  await listed.run();
  assert.equal(idsOf(listed.result()), 'c');
  assert.equal(listed.asked.length, 1);
  // The place the words name matters more than the city.
  const place = setUp({ shots: ['ab'], chosen: ['ab'], abouts: { a: NEW_YORK, b: 'Empire State Building' } });
  await place.run();
  assert.equal(idsOf(place.result()), 'b');
});

test('a clip without a proof is replaced by one whose text names the city, if that one passes too', async () => {
  const abouts = { c: NEW_YORK };
  const setUpWith = (replies: Reply[], shots = ['abc']) => setUp({ shots, named: false, replies, abouts });
  const better = setUpWith([says(unseen), says(unseen)]);
  await better.run();
  // b has no proof in its text, so Gemini is not asked about it.
  assert.deepEqual([idsOf(better.result()), better.asked.length], ['c', 2]);
  const worse = setUpWith([says(unseen), says({ ...unseen, ...WRONG })]);
  await worse.run();
  assert.deepEqual([idsOf(worse.result()), worse.asked.length], ['a', 2]);
  // Three clips at most, as before.
  const capped = setUp({ shots: ['abcde'], named: false, replies: [wrong, says(unseen), says({ ...unseen, ...WRONG })], abouts: { c: NEW_YORK, d: NEW_YORK, e: NEW_YORK } });
  await capped.run();
  assert.deepEqual([idsOf(capped.result()), capped.asked.length], ['b', 3]);
  // The next shot wants it, so it is left alone.
  const wanted = setUpWith([says(unseen)], ['ac', 'c']);
  await wanted.run();
  assert.equal(idsOf(wanted.result()), 'ac');
  // Gemini recognizing the city is a proof too, so there is nothing to look for.
  const seen = setUpWith([says()]);
  await seen.run();
  assert.deepEqual([idsOf(seen.result()), seen.asked.length], ['a', 1]);
});

test('a confirmed place is worth more than a proof of the city', async () => {
  const no = { ...unseen, confirmsPlace: false };
  const { run, result } = setUp({ shots: ['abc'], replies: [says(no), says(unseen), says(no)], abouts: { a: NEW_YORK, c: NEW_YORK } });
  await run();
  assert.equal(idsOf(result()), 'b');
  assert.equal(result().shots[0].placeId, 'esb');
  // With none confirmed, the one with a proof is used, without the words.
  const none = setUp({ shots: ['abc'], replies: [says(no), says(no), says(no)], abouts: { b: NEW_YORK } });
  await none.run();
  assert.equal(idsOf(none.result()), 'b');
  assert.equal(none.result().shots[0].screenText, null);
});

test('a clip that got longer is proven by its last look', async () => {
  const { run, result } = setUp({ shots: ['a', 'bcde'], named: false, replies: [says(), ...threeWrong, says(unseen)] });
  await run();
  assert.equal(result().cityLabel!.text, null);
});

test('Gemini has to recognize the city by a landmark it can name', () => {
  assert.equal(citySeenIn(PASS), 'Empire State Building');
  // "Could be this city" alone is not enough.
  for (const change of [unseen, { landmarks: [] }, { landmarks: [' '] }, { couldBeCity: false }]) assert.equal(citySeenIn({ ...PASS, ...change }), null);
});

test('the topic is dropped when every shot fails, after three clips each', async () => {
  const { run, asked, folder } = setUp({ shots: ['abcd', 'efgh'], replies: [...threeWrong, ...threeWrong] });
  await assert.rejects(run(), /No clip passed the footage check for shot 1 and shot 2,/);
  assert.equal(asked.length, 6);
  assert.equal(readJson<unknown[]>(join(folder, 'rejected-clips.json')).length, 6);
  assert.equal(fileExists(join(folder, 'footage-check.json')), false);
  await assert.rejects(run(), /dropped/);
});

test('one failed shot of three is left out, and the other two stay as they are', async () => {
  const { run, result, asked, workFolder } = setUp({ shots: ['a', 'bcde', 'f'], seconds: 3.5, replies: [says(), ...threeWrong] });
  await run();
  assert.equal(idsOf(result()), 'af');
  assert.deepEqual(result().shots.map(({ shot, seconds }) => [shot, seconds]), [[1, 3.5], [3, 3.5]]);
  assert.deepEqual(result().leftOut.map(({ shot }) => shot), [2]);
  // Nine seconds with the end card is long enough, so nothing is looked at again.
  assert.equal(asked.length, 5);
  assert.deepEqual(readJson<{ clip: string }[]>(join(workFolder, 'used-clips.json')).map((used) => used.clip), ['pixabay-a', 'pixabay-f']);
});

test('a shot that is left alone gets longer, and is looked at again over its whole length', async () => {
  const { run, result, asked, askedCloseUp, frameTimesUsed, folder } = setUp({ shots: ['a', 'bcde'], replies: [says(), ...threeWrong] });
  await run();
  assert.deepEqual(result().shots.map(({ shot, seconds }) => [shot, seconds]), [[1, 7]]);
  assert.deepEqual([asked.length, askedCloseUp.length], [5, 2]);
  assert.equal(JSON.parse(asked[4].body).system_instruction, JSON.parse(asked[0].body).system_instruction);
  // The whole frames and then the close-ups, over all 7 seconds.
  assert.deepEqual(frameTimesUsed.slice(-6), ['1.20', '4.00', '6.80', '1.20', '4.00', '6.80']);
  // Both looks stay on record.
  assert.deepEqual(result().checks.map(({ shot }) => shot), [1, 2, 2, 2, 1]);
  assert.ok(fileExists(join(folder, 'checks/shot-1-pixabay-a.json')) && fileExists(join(folder, 'checks/shot-1-pixabay-a-longer.json')));
});

test('the topic is dropped when the shots that passed are not enough for a video', async () => {
  const start = [says(), ...threeWrong];
  const shots = ['a', 'bcde'];
  for (const [options, message] of [
    [{ replies: [...start, wrong] }, /not right for its whole new length/],
    [{ replies: start, closeUps: [noLogo, hasLogo] }, /not right for its whole new length/],
    // The words name a place that the longer part doesn't confirm.
    [{ replies: [...start, says({ confirmsPlace: false })] }, /not right for its whole new length/],
    [{ replies: start, clipSeconds: 7.9 }, /too short to fill the video/],
    [{ replies: [says({ confirmsPlace: false }), ...threeWrong] }, /the other shots have no words/],
  ] as const) {
    const { run, folder } = setUp({ shots, ...options, replies: [...options.replies], closeUps: 'closeUps' in options ? [...options.closeUps] : [] });
    await assert.rejects(run(), message);
    assert.equal(fileExists(join(folder, 'footage-check.json')), false);
  }
});

test('no clip is used twice, and one with a logo is not looked at again', async () => {
  const { run, result, asked } = setUp({ shots: ['ab', 'cab'], replies: [says({ logos: true }), says(), says(WRONG)] });
  // Shot 1 rejects a for its logo and takes b. Shot 2 rejects c, and then has nothing left. Then b is looked at again.
  await run();
  assert.equal(asked.length, 4);
  assert.equal(idsOf(result()), 'b');
});

test("another shot's first choice is only taken when nothing else fits", async () => {
  const spare = setUp({ shots: ['abc', 'bd'], replies: [says(WRONG)] });
  await spare.run();
  assert.equal(idsOf(spare.result()), 'cb');
  const none = setUp({ shots: ['ab', 'bc'], replies: [says(WRONG)] });
  await none.run();
  assert.equal(idsOf(none.result()), 'bc');
});

test('a clip that is gone, unreadable, or not for AI training is passed over', async () => {
  for (const options of [{ gone: 'a' }, { unreadable: 'a' }, { shots: ['nb'] }]) {
    const { run, result, asked } = setUp(options);
    await run();
    assert.equal(idsOf(result()), 'b', JSON.stringify(options));
    assert.equal(asked.length, 1);
  }
});

test('a clip another short used in the meantime is passed over', async () => {
  const { run, result, workFolder } = setUp();
  markUsed(join(workFolder, 'used-clips.json'), { id: 'other', city: 'New York' }, ['pixabay-a'], new Date());
  await run();
  assert.equal(idsOf(result()), 'b');
});

test('a saved answer is only used again if the question is still the same', async () => {
  const { run, asked, folder } = setUp();
  await run();
  const again = async () => {
    rmSync(join(folder, 'footage-check.json'));
    await run();
    return asked.length;
  };
  assert.equal(await again(), 1);
  const file = join(folder, 'checks', 'shot-1-pixabay-a.json');
  const { asked: question, answer } = readJson<{ asked: string; answer: unknown }>(file);
  saveJson(file, { asked: question.replace(footageCheck.name, 'another-model'), answer });
  assert.equal(await again(), 2);
});

test('Gemini gets frames and what the shot needs, and nothing about people', async () => {
  const { run, asked } = setUp();
  await run();
  const { headers, body } = asked[0];
  assert.equal(headers['x-goog-api-key'], KEY);
  const { model, store, input } = JSON.parse(body);
  assert.equal(model, footageCheck.name);
  assert.equal(store, false);
  assert.deepEqual(input.map(({ type }: { type: string }) => type), ['text', 'image', 'image', 'image']);
  assert.equal(input[0].text, 'The shot needs: A tower at dusk\nCity: New York\nExact place to confirm: Empire State Building');
  assert.ok(!body.includes(AUTHOR) && !body.includes('example.com') && !body.includes(KEY));
});

test("Google's limits stop the run at once, and say when to carry on", async () => {
  const limits = [
    [{ error: { code: 'quota_exceeded', message: 'project 123' } }, /midnight Pacific/],
    [{ error: { code: 429, status: 'RESOURCE_EXHAUSTED', details: [{ violations: [{ quotaId: 'RequestsPerDayPerProject' }] }] } }, /midnight Pacific/],
    [{ error: { code: 'rate_limit_exceeded', message: 'project 123' } }, /Wait a few minutes/],
    ['', /Wait a few minutes/],
  ] as const;
  for (const [body, message] of limits) {
    const { run, asked, result } = setUp({ replies: [says(WRONG), failed(429, body)] });
    await assert.rejects(run(), (error: Error) => message.test(error.message) && !error.message.includes('123'));
    assert.equal(asked.length, 2);
    // The first clip's answer was saved, so it isn't asked again.
    await run();
    assert.equal(asked.length, 3);
    assert.equal(idsOf(result()), 'b');
  }
});

test('our own limits come first: a full day stops, and calls are spread out', async () => {
  const full = setUp();
  const calls = join(full.workFolder, 'gemini-calls.json');
  saveJson(calls, Array(footageCheck.callsPerDay).fill(Date.now() - 1000));
  await assert.rejects(full.run(), new RegExp(`Our own limit of ${footageCheck.callsPerDay}`));
  assert.equal(full.asked.length, 0);
  // Yesterday's calls don't count.
  saveJson(calls, Array(footageCheck.callsPerDay).fill(Date.now() - 86_500_000));
  await full.run();
  assert.equal(readJson<number[]>(calls).length, 2);

  // Long enough that a busy computer can't use it all up between the two calls.
  const paced = setUp({ replies: [says(WRONG)], geminiGapMs: 1000 });
  await paced.run();
  const [first, second] = readJson<number[]>(join(paced.workFolder, 'gemini-calls.json'));
  assert.ok(second - first >= 995, `only ${second - first} ms apart`);
  assert.ok(paced.lines.some((line) => line.startsWith('Waiting')));
});

test('two copies of the repo share one count of Gemini calls', async () => {
  const geminiCallsFile = join(mkdtempSync(join(tmpdir(), 'home-')), '.strae', 'gemini-calls.json');
  const [one, other] = [setUp(), setUp()];
  for (const { setup } of [one, other]) await runShort(['--resume', ID], { ...setup, geminiCallsFile }, [footageCheckStage]);
  assert.equal(readJson<number[]>(geminiCallsFile).length, 4);
  assert.equal(fileExists(join(one.workFolder, 'gemini-calls.json')), false);

  saveJson(geminiCallsFile, Array(footageCheck.callsPerDay).fill(Date.now() - 1000));
  const third = setUp();
  await assert.rejects(runShort(['--resume', ID], { ...third.setup, geminiCallsFile }, [footageCheckStage]), /Our own limit/);
  assert.equal(third.asked.length, 0);
});

test('two shorts at the same time lose no call, and still keep the gap', async () => {
  const geminiCallsFile = join(mkdtempSync(join(tmpdir(), 'home-')), '.strae', 'gemini-calls.json');
  const setups = [setUp(), setUp()].map(({ setup }) => ({ ...setup, geminiCallsFile, geminiGapMs: 200 }));
  await Promise.all(setups.map((setup) => runShort(['--resume', ID], setup, [footageCheckStage])));
  const calls = readJson<number[]>(geminiCallsFile);
  assert.equal(calls.length, 4);
  for (const [i, time] of calls.slice(1).entries()) assert.ok(time - calls[i] >= 200, `only ${time - calls[i]} ms apart`);
});

test('a busy Gemini and an unfinished answer share two retries', async () => {
  const unfinished: Reply = () => Response.json({ ...saved('gemini-check-pass'), status: 'incomplete' });
  const fine = setUp({ replies: [failed(503), unfinished] });
  await fine.run();
  assert.equal(fine.asked.length, 3);
  const bad = setUp({ replies: [unfinished, failed(503), unfinished] });
  await assert.rejects(bad.run(), /no tries are left/);
  assert.equal(bad.asked.length, 3);
});

test('the key is never printed or saved', async () => {
  const { run, lines, folder, workFolder } = setUp({ replies: [failed(400)] });
  await assert.rejects(run(), (error: Error) => error.message === 'Gemini answered with error 400');
  await run();
  const files = readdirSync(workFolder, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());
  const all = files.map((entry) => readFileSync(join(entry.parentPath, entry.name), 'utf8')).join('') + lines.join('');
  assert.ok(folder && !all.includes(KEY));
});

test('the frames come from the part of the clip we would use', () => {
  assert.deepEqual(frameTimes(4).map((time) => Number(time.toFixed(2))), [0.9, 2.5, 4.1]);
});

const hasFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0;
test('the close-ups are the four quarters of each frame, in reading order', { skip: hasFfmpeg ? false : 'FFmpeg is not installed here' }, async () => {
  const folder = mkdtempSync(join(tmpdir(), 'quarters-'));
  const clip = join(folder, 'clip.mp4');
  const boxes = ['x=54:y=0:color=gray', 'x=0:y=96:color=silver', 'x=54:y=96:color=white'].map((box) => `drawbox=w=54:h=96:t=fill:${box}`);
  await runFfmpeg(['-f', 'lavfi', '-i', `color=black:size=108x192:rate=10:duration=5,${boxes.join()}`, '-pix_fmt', 'yuv420p', clip]);
  const files = await saveCloseUps(runFfmpeg, clip, 4, folder, 'frame');
  assert.equal(files.length, 12);
  const brightness = await Promise.all(
    files.slice(0, 4).map(async (file) => {
      const raw = `${file}.gray`;
      await runFfmpeg(['-i', file, '-vf', 'crop=200:200,scale=1:1,format=gray', '-f', 'rawvideo', raw]);
      return readFileSync(raw)[0];
    }),
  );
  assert.deepEqual(brightness, [...brightness].sort((a, b) => a - b));
  assert.ok(brightness[0] < 20 && brightness[3] > 235, brightness.join());
  rmSync(folder, { recursive: true });
});

test('a wide video gives three tall frames', { skip: hasFfmpeg ? false : 'FFmpeg is not installed here' }, async () => {
  const folder = mkdtempSync(join(tmpdir(), 'frames-'));
  const wide = join(folder, 'wide.mp4');
  await runFfmpeg(['-f', 'lavfi', '-i', 'testsrc=size=640x360:rate=10:duration=5', '-pix_fmt', 'yuv420p', wide]);
  const frames = await saveFrames(runFfmpeg, wide, 4, folder, 'frame');
  assert.equal(new Set(frames.map((frame) => readFileSync(frame, 'base64'))).size, 3);
  for (const frame of frames) {
    const size = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', frame], { encoding: 'utf8' });
    assert.equal(size.trim(), '720,1280');
  }
  rmSync(folder, { recursive: true });
});

test('a ranking leaves out a place no clip confirms, and this or that leaves out whole pairs', async () => {
  const unsure = says({ confirmsPlace: false });
  const inStyle = (style: string, shots: string[], named: boolean, replies: Reply[]) => {
    const short = setUp({ shots, named, replies });
    const file = join(short.folder, 'script.json');
    saveJson(file, { ...readJson<object>(file), style });
    return short;
  };
  const ranking = inStyle('ranking', ['a', 'b', 'c', 'd'], true, [says(), unsure]);
  await ranking.run();
  assert.equal(idsOf(ranking.result()), 'acd');
  assert.deepEqual(ranking.result().leftOut.map(({ shot }) => shot), [2]);

  const pick = inStyle('pick', ['a', 'b', 'c', 'd', 'e', 'f'], false, [says(), says(), says(), says(WRONG)]);
  await pick.run();
  assert.equal(idsOf(pick.result()), 'abef');
  assert.deepEqual(pick.result().leftOut.map(({ shot }) => shot), [3, 4]);

  const tooFew = inStyle('pick', ['a', 'b', 'c', 'd', 'e', 'f'], false, [says(WRONG), says(), says(WRONG)]);
  await assert.rejects(tooFew.run(), /2 shots are too few for the style pick/);
});
