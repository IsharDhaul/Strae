import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import type Anthropic from '@anthropic-ai/sdk';

import { scriptModel } from '../config.ts';
import { readJson } from '../lib/files.ts';
import { readTracks } from '../lib/music.ts';
import { runShort as run } from '../run.ts';
import type { ShotList } from '../schema.ts';
import { fallbackProblems, quickClipProblems, readAnswer, scriptStage, type ScriptResult } from './script.ts';

const fixtures = join(import.meta.dirname, '../fixtures');
const good = readJson<Anthropic.Message>(join(fixtures, 'claude-quick.json'));
const goodText = good.content.find((block) => block.type === 'text')!.text;
const KEY = 'fake-key-for-tests';
const bridge = { id: 'ca930aec-061f-4f5c-8e2e-701f24459466', name: 'Brooklyn Bridge' };

/** Only the script, so these tests need no footage. */
const runShort = (args: string[], setup: Parameters<typeof run>[1]) => run(args, setup, [scriptStage]);

/** The saved answer with other text, as if Claude had written that. */
const answering = (text: string, more: Partial<Anthropic.Message> = {}) => ({
  ...good,
  content: [{ type: 'text' as const, text, citations: null }],
  ...more,
});
const tooManyShots = answering(JSON.stringify({ ...JSON.parse(goodText), segments: Array(4).fill(JSON.parse(goodText).segments[0]) }));

type Sent = { headers: Headers; body: Anthropic.MessageCreateParamsNonStreaming };

/** A run in its own folder, with a stand-in for Claude that gives these answers in order. */
function setUp(answers: (object | number)[], env: NodeJS.ProcessEnv = {}) {
  const root = mkdtempSync(join(tmpdir(), 'shorts-'));
  const placesFolder = join(root, 'places');
  const workFolder = join(root, 'work');
  const musicFolder = join(root, 'music');
  for (const folder of [placesFolder, musicFolder]) mkdirSync(folder);
  for (const { file } of readTracks()) writeFileSync(join(musicFolder, file), 'music');
  cpSync(join(fixtures, 'places.json'), join(placesFolder, 'sample.json'));
  const sent: Sent[] = [];
  const lines: string[] = [];
  const setup = {
    workFolder,
    placesFolder,
    musicFolder,
    env: { ANTHROPIC_API_KEY: KEY, SHORTS_MAX_USD_PER_SHORT: '0.50', ...env },
    log: (line: string) => void lines.push(line),
    retryWaitMs: 0,
    now: new Date(2026, 11, 28, 23, 30),
    fetch: (async (_url, init) => {
      sent.push({ headers: new Headers(init?.headers), body: JSON.parse(String(init?.body)) });
      const answer = answers.shift();
      if (answer === undefined) throw new Error('One call too many');
      if (typeof answer === 'number') return Response.json({ type: 'error', error: { type: 'x', message: KEY } }, { status: answer });
      return Response.json(answer);
    }) as typeof fetch,
  };
  const saved = <T>(id: string, name: string) => readJson<T>(join(workFolder, id, `${name}.json`));
  return { setup, sent, lines, saved, workFolder };
}

const args = ['--format', 'quick', '--topic', 'Brooklyn Bridge at sunrise', '--city', 'New York', '--area', 'sample'];

test("Claude's saved answer becomes a shot list, and its cost is kept", async () => {
  const { setup, sent, saved } = setUp([good]);
  const id = await runShort(args, setup);
  assert.equal(id, 'brooklyn-bridge-at-sunrise-20261228');

  const { shotList } = saved<ScriptResult>(id, 'script');
  assert.equal(shotList.id, id);
  assert.equal(shotList.city, 'New York');
  assert.ok(shotList.segments.some(({ placeId }) => placeId === bridge.id));

  const { input_tokens, output_tokens } = good.usage;
  const [payment] = saved<{ usd: number }[]>(id, 'spend');
  assert.equal(payment.usd, (input_tokens * scriptModel.inputPrice + output_tokens * scriptModel.outputPrice) / 1_000_000);
  assert.equal(sent[0].body.model, scriptModel.name);
});

test('Claude gets only names and IDs of a few places', async () => {
  const { setup, sent } = setUp([good]);
  await runShort(args, setup);
  const message = String(sent[0].body.messages[0].content);
  assert.ok(message.includes(`${bridge.id} | ${bridge.name}`));
  for (const extra of ['Water St', 'http', 'latitude', 'Sé de Lisboa']) assert.ok(!message.includes(extra), extra);
});

test('a shot list that breaks the rules goes back once, with the problems', async () => {
  const { setup, sent } = setUp([tooManyShots, good]);
  await runShort(args, setup);
  assert.equal(sent.length, 2);
  assert.match(String(sent[1].body.messages[0].content), /There are 4 shots/);
});

test('a second bad shot list drops the topic, and nothing is saved as done', async () => {
  const { setup, sent, workFolder } = setUp([tooManyShots, answering('not JSON')]);
  await assert.rejects(runShort(args, setup), /topic is dropped/);
  assert.equal(sent.length, 2);
  assert.ok(!readdirSync(join(workFolder, 'brooklyn-bridge-at-sunrise-20261228')).includes('script.json'));
  // Resuming would only pay for the same topic again.
  await assert.rejects(runShort(['--resume', 'brooklyn-bridge-at-sunrise-20261228'], setup), /was dropped/);
  assert.equal(sent.length, 2);
});

test('an unfinished answer is not trusted, even if it looks right', async () => {
  const { setup, sent } = setUp([{ ...good, stop_reason: 'max_tokens' }, good]);
  await runShort(args, setup);
  assert.equal(sent.length, 2);
});

test('a refusal stops at once', async () => {
  const { setup, sent } = setUp([answering('', { stop_reason: 'refusal' })]);
  await assert.rejects(runShort(args, setup), /refused/);
  assert.equal(sent.length, 1);
});

test('busy answers and bad answers together never make more than three calls', async () => {
  const { setup, sent, lines } = setUp([529, 529, tooManyShots, good]);
  await assert.rejects(runShort(args, setup), /no tries are left/);
  assert.equal(sent.length, 3);
  assert.equal(lines.filter((line) => line.includes('error 529')).length, 2);
});

test('--resume starts at the stage that failed, and skips finished ones', async () => {
  const { setup, sent, lines } = setUp([401, good]);
  await assert.rejects(runShort(args, setup), /error 401/);
  assert.equal(sent.length, 1);
  assert.ok(lines.some((line) => line.includes('--resume brooklyn-bridge-at-sunrise-20261228')));

  const resume = ['--resume', 'brooklyn-bridge-at-sunrise-20261228'];
  await runShort(resume, setup);
  await runShort(resume, setup);
  assert.equal(sent.length, 2);
});

test('no call is made without a key, without a cap, or with a cap that is too low', async () => {
  for (const [env, message] of [
    [{ ANTHROPIC_API_KEY: '' }, /ANTHROPIC_API_KEY is missing/],
    [{ SHORTS_MAX_USD_PER_SHORT: undefined }, /SHORTS_MAX_USD_PER_SHORT is missing/],
    [{ SHORTS_MAX_USD_PER_SHORT: '0.01' }, /spending cap/],
  ] as const) {
    const { setup, sent } = setUp([good], env);
    await assert.rejects(runShort(args, setup), message);
    assert.equal(sent.length, 0);
  }
});

test('the key goes only to Claude, never into errors, output or saved files', async () => {
  const { setup, sent, lines, workFolder } = setUp([401]);
  const error: Error = await runShort(args, setup).then(
    () => assert.fail('should not work'),
    (reason) => reason,
  );
  assert.equal(sent[0].headers.get('authorization'), `Bearer ${KEY}`);
  const files = readdirSync(workFolder, { recursive: true, withFileTypes: true }).filter((file) => file.isFile());
  assert.ok(files.length > 0);
  const kept = files.map((file) => readFileSync(join(file.parentPath, file.name), 'utf8'));
  for (const text of [...kept, ...lines, error.message, String(error.stack), String(error.cause)]) assert.ok(!text.includes(KEY));
});

test('the same topic twice in a day makes two shorts', async () => {
  const { setup } = setUp([good, good]);
  await runShort(args, setup);
  assert.equal(await runShort(args, setup), 'brooklyn-bridge-at-sunrise-20261228-2');
});

test('unknown formats, missing topics and unsafe IDs are turned down', async () => {
  const { setup } = setUp([]);
  await assert.rejects(runShort(['--format', 'list', '--topic', 'x', '--city', 'y'], setup), /Only --format quick/);
  await assert.rejects(runShort(['--format', 'quick'], setup), /Say what to make/);
  await assert.rejects(runShort(['--resume', '../places'], setup), /no short with that ID/);
  await assert.rejects(runShort(['--colour', 'red'], setup), /colour/);
});

test('a place only Claude can recognize is caught too', async () => {
  const draft = JSON.parse(goodText);
  const neutral = draft.segments.find(({ placeId }: { placeId: string | null }) => placeId === null);
  Object.assign(neutral, { screenText: 'Dumbo at dawn, before anyone else', placesNamed: ['Dumbo'] });
  const { setup, sent } = setUp([answering(JSON.stringify(draft)), good]);
  await runShort(args, setup);
  assert.match(String(sent[1].body.messages[0].content), /without its placeId: Dumbo/);
});

const withMood = (mood: string, change = (text: string) => text) => answering(change(JSON.stringify({ ...JSON.parse(goodText), mood })));

test("Claude's mood is kept with the script, and it is only offered moods that suit the topic", async () => {
  const { setup, sent, saved } = setUp([good]);
  const id = await runShort(args, setup);
  assert.equal(saved<ScriptResult>(id, 'script').mood, 'calm');
  // The topic is a sunrise.
  assert.match(String(sent[0].body.messages[0].content), /Moods you can choose: calm\n/);
});

test('a mood that was not offered goes back, and so does a calm beach', async () => {
  const notOffered = setUp([withMood('epic'), good]);
  await runShort(args, notOffered.setup);
  assert.match(String(notOffered.sent[1].body.messages[0].content), /mood epic was not offered/);

  const calmBeach = setUp([withMood('calm', (text) => text.replace('City buildings across water', 'A beach')), good]);
  await runShort(args, calmBeach.setup);
  assert.match(String(calmBeach.sent[1].body.messages[0].content), /never calm or dreamy/);
});

test('a city or a sight with Beach or Island in its name is not a beach', () => {
  const answerFor = (city: string, mustShow: string) => {
    const segments = [{ ...shot, query: 'Miami Beach skyline night', mustShow, placesNamed: [] }];
    return readAnswer(answering(JSON.stringify({ title: 'Skyline', mood: 'dreamy', segments })), { id: 'x', format: 'quick', city }, [], ['calm', 'dreamy']);
  };
  assert.deepEqual(answerFor('Miami Beach', 'Tall buildings in Miami Beach at night').problems, []);
  assert.match(answerFor('Miami Beach', 'Tall buildings behind a beach').problems.join(), /never calm or dreamy/);
});

test('--mood always wins, and stays when the short is resumed', async () => {
  const { setup, sent, saved } = setUp([401, withMood('calm', (text) => text.replace('City buildings across water', 'A beach'))]);
  await assert.rejects(runShort([...args, '--mood', 'Dreamy'], setup), /error 401/);
  const id = await runShort(['--resume', 'brooklyn-bridge-at-sunrise-20261228'], setup);
  assert.equal(saved<ScriptResult>(id, 'script').mood, 'dreamy');
  const message = String(sent[1].body.messages[0].content);
  assert.match(message, /Mood: dreamy. A person chose it/);
  assert.doesNotMatch(message, /Moods you can choose/);
});

test('a wrong --mood, or one on a short that exists, is turned down', async () => {
  const { setup, sent } = setUp([]);
  await assert.rejects(runShort([...args, '--mood', 'loud'], setup), /one of: calm, dreamy, upbeat, epic/);
  await assert.rejects(runShort(['--resume', 'x', '--mood', 'epic'], setup), /only works when you start/);
  assert.equal(sent.length, 0);
});

test('without music for the mood nothing is paid, and the short can be resumed once it is there', async () => {
  const { setup, sent } = setUp([good]);
  const empty = { ...setup, musicFolder: join(setup.workFolder, 'nothing') };
  await assert.rejects(runShort(args, empty), /needs a track that is calm/);
  await assert.rejects(runShort([...args, '--mood', 'epic'], empty), /needs a track that is epic/);
  assert.equal(sent.length, 0);
  await runShort(['--resume', 'brooklyn-bridge-at-sunrise-20261228'], setup);
  assert.equal(sent.length, 1);
});

const shot = { voice: null, screenText: 'Get up early for this one', query: 'a', backupQuery: 'b', mustShow: 'c', placeId: null, sourceUrl: null };

const listOf = (...segments: ShotList['segments']): ShotList => ({ id: 'x', format: 'quick', city: 'New York', title: 'Bridge', segments });

function problemsWith(change: Partial<ShotList['segments'][number]>): string {
  const segments = [shot, { ...shot, ...change }];
  return quickClipProblems({ id: 'x', format: 'quick', city: 'New York', title: 'Bridge', segments }, [bridge]).join('\n');
}

test('text that follows the rules passes', () => {
  assert.equal(problemsWith({}), '');
  assert.equal(problemsWith({ screenText: null }), '');
  assert.equal(problemsWith({ screenText: "Slow down. You'll see why I waited" }), '');
  for (const screenText of ['Brooklyn Bridge, as the sky warms', 'Morning on Brooklyn Bridge, take it slow', 'Brooklyn Bridge, New York']) {
    assert.equal(problemsWith({ screenText, placeId: bridge.id }), '', screenText);
  }
});

test('a place is named only with its ID', () => {
  for (const screenText of ['brooklyn bridge at dawn', 'Dawn in New York', 'New York at dawn', 'Coffee in Dumbo first', 'DUMBO at dawn', 'SoHo in the rain']) {
    assert.match(problemsWith({ screenText }), /names a place without its placeId/, screenText);
  }
  assert.match(problemsWith({ screenText: 'Brooklyn Bridge from Dumbo', placeId: bridge.id }), /placeId: Dumbo/);
  assert.match(problemsWith({ screenText: 'The old bridge', placeId: bridge.id }), /exactly as listed/);
  assert.match(problemsWith({ screenText: null, placeId: bridge.id }), /no text names the place/);
  assert.match(problemsWith({ placeId: 'made-up' }), /not in the list/);
});

test('facts, voice, long text and long searches are caught', () => {
  assert.match(problemsWith({ screenText: 'Open since 1883' }), /number/);
  for (const screenText of ['Free all day', 'The oldest in town', 'Here since forever', 'Three miles of path', 'Eighteen steps up']) {
    assert.match(problemsWith({ screenText }), /reads as a fact/, screenText);
  }
  assert.match(problemsWith({ screenText: 'Go now!' }), /exclamation/);
  for (const screenText of ['Stay late 🌅', 'Up → there', 'Stay for ชม']) assert.match(problemsWith({ screenText }), /font lacks/);
  assert.doesNotMatch(problemsWith({ screenText: 'Slow down… it’s a “café” kind of morning' }), /font lacks/);
  assert.match(problemsWith({ screenText: 'a'.repeat(61) }), /longer than 60/);
  assert.match(problemsWith({ query: 'a'.repeat(101) }), /longer than 100/);
  assert.match(problemsWith({ voice: 'Hello' }), /no voice/);
  assert.match(problemsWith({ sourceUrl: 'https://example.com' }), /no source/);
});

test('ordinary words and names with numbers are not mistaken for problems', () => {
  const places = [bridge, { id: 'park', name: 'Park' }, { id: 'memorial', name: '9/11 Memorial & Museum' }];
  const check = (city: string, title: string, screenText: string, placeId: string | null = null) =>
    quickClipProblems({ id: 'x', format: 'quick', city, title, segments: [shot, { ...shot, screenText, placeId }] }, places);
  assert.deepEqual(check('New York', 'Park', 'A slow morning in the park'), []);
  assert.deepEqual(check('New York', 'Park', 'Save this for a slow Sunday'), []);
  assert.deepEqual(check('Nice', 'Morning', 'A nice slow morning'), []);
  assert.deepEqual(check('New York', '9/11 Memorial & Museum at dusk', '9/11 Memorial & Museum at dusk', 'memorial'), []);
  assert.match(check('Lisbon', 'Morning', 'Lisbon wakes up slowly').join(), /Lisbon/);
});

test('a clip always keeps some words if a place cannot be confirmed', () => {
  const only = { ...shot, screenText: 'Brooklyn Bridge at dawn', placeId: bridge.id };
  assert.match(fallbackProblems(listOf(only), [bridge]).join(), /no words/);
  assert.deepEqual(fallbackProblems(listOf(only, shot), [bridge]), []);
});

test('what a shot must show never names a sight, so a clip of another one can still be used', () => {
  const park = { id: 'park', name: 'Park' };
  const named = (mustShow: string, placeId: string | null) => fallbackProblems(listOf(shot, { ...shot, mustShow, placeId }), [bridge, park]).join();
  assert.equal(named('A large bridge over water at dawn', bridge.id), '');
  assert.match(named('The Brooklyn Bridge at dawn', bridge.id), /Shot 2: mustShow names "Brooklyn Bridge"/);
  assert.match(named('The brooklyn bridge at dawn', null), /mustShow names/);
  // An ordinary word, unless it is the place of this shot.
  assert.equal(named('A path in a park', null), '');
  assert.equal(named('Park benches in the shade', null), '');
  assert.match(named('A path in a park', 'park'), /mustShow names "Park"/);
  assert.match(named('The Park at dusk', null), /mustShow names "Park"/);
});

test('a shot list whose mustShow names the place goes back', async () => {
  const draft = JSON.parse(goodText);
  draft.segments.find(({ placeId }: { placeId: string | null }) => placeId === bridge.id).mustShow = 'The Brooklyn Bridge at dawn.';
  const { setup, sent } = setUp([answering(JSON.stringify(draft)), good]);
  await runShort(args, setup);
  assert.match(String(sent[1].body.messages[0].content), /Describe the kind of view instead/);
});
