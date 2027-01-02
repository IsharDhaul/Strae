import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { fileExists, readJson } from '../shorts/lib/files.ts';
import { jsonOf, type GeminiAnswer } from '../shorts/lib/gemini.ts';
import { Verdict } from '../shorts/stages/footage-check.ts';
import { findPhotos, type Choices } from './find.ts';
import { withoutDetails } from './jpeg.ts';

type Hit = { id: number; tags: string };
const { hits } = readJson<{ hits: Hit[] }>(join(import.meta.dirname, 'fixtures/pixabay-photos.json'));
const answer = readJson<GeminiAnswer>(join(import.meta.dirname, '../shorts/fixtures/gemini-check-pass.json'));
const PASS = Verdict.parse(jsonOf(answer));
const PIXABAY_KEY = 'fake-pixabay-key';
const GEMINI_KEY = 'fake-gemini-key';
const LANDMARK = ['--city', 'Lisbon', '--landmark', 'Belém Tower'];

const part = (kind: number, text: string) => Buffer.concat([Buffer.from([0xff, kind, 0, text.length + 2]), Buffer.from(text)]);
const START = Buffer.from([0xff, 0xd8]);
const PICTURE = Buffer.from([0xff, 0xda, 0, 2, 1, 2, 3, 0xff, 0xd9]);
const JPEG = Buffer.concat([START, part(0xe0, 'JFIF'), part(0xe1, 'Exif Jane Doe'), part(0xe2, 'colors'), part(0xfe, 'by Jane'), PICTURE]);

/** Stand-ins for Pixabay and Gemini. `verdicts` are Gemini's answers in order, and then it says yes. */
function setUp({ verdicts = [] as Partial<Verdict>[], upright = hits, wide = [] as Hit[], gone = 0 } = {}) {
  const workFolder = mkdtempSync(join(tmpdir(), 'photos-'));
  const searches: URL[] = [];
  const downloads: string[] = [];
  const asked: string[] = [];
  const lines: string[] = [];
  const setup = {
    workFolder,
    env: { PIXABAY_API_KEY: PIXABAY_KEY, GEMINI_API_KEY: GEMINI_KEY, SHORTS_MAX_USD_PER_SHORT: '0.50' },
    log: (line: string) => void lines.push(line),
    now: new Date('2027-01-02T12:00:00Z'),
    retryWaitMs: 0,
    geminiGapMs: 0,
    fetch: (async (address, options) => {
      const url = new URL(String(address));
      if (url.pathname === '/api/') {
        searches.push(url);
        return Response.json({ hits: url.searchParams.get('orientation') === 'vertical' ? upright : wide });
      }
      if (url.host === 'pixabay.com') {
        downloads.push(url.pathname);
        if (url.pathname.includes(`/${gone}_`)) return new Response('', { status: 404 });
        return new Response(JPEG, { headers: { 'content-type': 'image/jpeg' } });
      }
      asked.push(String(options!.body));
      const text = JSON.stringify({ ...PASS, ...verdicts.shift() });
      return Response.json({ ...answer, steps: [{ type: 'model_output', content: [{ type: 'text', text }] }] });
    }) as typeof fetch,
  };
  const folderOf = (place: string) => join(workFolder, place);
  return {
    setup, searches, downloads, asked, lines, folderOf,
    async run(args = LANDMARK) {
      const folder = folderOf(await findPhotos(args, setup));
      return { folder, choices: readJson<Choices>(join(folder, 'choices.json')), page: readFileSync(join(folder, 'page.html'), 'utf8') };
    },
  };
}
const idsOf = ({ photos }: Choices) => photos.map(({ id }) => Number(id));

test('a landmark gets three upright photos, with their credits and links on the page', async () => {
  const { run, searches, downloads, asked } = setUp();
  const { choices, page, folder } = await run();
  assert.deepEqual(idsOf(choices), [1, 3, 4]);
  assert.equal(choices.landmark, 'Belém Tower');
  assert.deepEqual(choices.photos[0].credit, { text: 'Sample Author 1 / Pixabay', url: 'https://pixabay.com/photos/id-1/' });
  for (const { file, credit } of choices.photos) assert.ok(page.includes(`src="${file}"`) && page.includes(credit.url) && fileExists(join(folder, file)));
  // Three were enough, so no wide search, and nothing else was downloaded or sent.
  assert.deepEqual([searches.length, downloads.length, asked.length], [1, 3, 3]);
  assert.equal(searches[0].searchParams.get('image_type'), 'photo');
});

test('photos that are AI-made, closed to AI training, unmarked, small or of another place are never downloaded', async () => {
  const { run, downloads, lines } = setUp({ verdicts: Array(9).fill({ showsShot: false }) });
  await assert.rejects(run(), /No photo passed/);
  assert.deepEqual(downloads.map((path) => Number(/\d+/.exec(path)![0])).sort(), [1, 3, 4, 5]);
  assert.match(lines.join('\n'), /1 whose text names another place, 2 not marked as fine for AI training/);
});

test('a landmark has to be confirmed by the picture, whatever its text says', async () => {
  const { run, lines, folderOf } = setUp({ verdicts: [{ confirmsPlace: false }] });
  const { choices } = await run();
  assert.deepEqual(idsOf(choices), [3, 4, 5]);
  assert.match(lines.join('\n'), /nothing proves it is Belém Tower/);
  assert.equal(fileExists(join(folderOf('lisbon-pt-belem-tower'), 'pixabay-1.jpg')), false);
});

test('a city is proven by the picture or by its text, and a text with two places proves nothing', async () => {
  const unseen = { recognizesCity: false };
  const other = { ...hits[1], id: 20, tags: 'Lisbon, Madrid, street' };
  const { run } = setUp({ upright: [other, hits[1]], wide: [{ ...other, id: 21 }], verdicts: [unseen, unseen, {}] });
  assert.deepEqual(idsOf((await run(['--city', 'Lisbon'])).choices), [2, 21]);
});

test('logos, children, clear faces and AI-made looks are rejected, and wide photos fill in', async () => {
  const wide = [{ ...hits[0], id: 30 }];
  const { run, searches } = setUp({ wide, verdicts: [{ logos: true }, { children: true }, { clearFaces: true }, { looksAiMade: true }] });
  assert.deepEqual(idsOf((await run()).choices), [30]);
  assert.deepEqual(searches.map(({ searchParams }) => searchParams.get('orientation')), ['vertical', 'horizontal']);
});

test('Gemini is asked about at most 12 photos', async () => {
  const many = Array.from({ length: 20 }, (_, i) => ({ ...hits[0], id: 100 + i }));
  const { run, asked } = setUp({ upright: many, verdicts: Array(20).fill({ showsShot: false }) });
  await assert.rejects(run(), /No photo passed/);
  assert.equal(asked.length, 12);
});

test('a photo Pixabay no longer has is skipped', async () => {
  assert.deepEqual(idsOf((await setUp({ gone: 1 }).run()).choices), [3, 4, 5]);
});

test('running it again asks nobody again, and a run that finds nothing leaves no old page', async () => {
  const { run, setup, searches, downloads, asked, folderOf } = setUp();
  const first = await run();
  const counts = () => [searches.length, downloads.length, asked.length];
  const before = counts();
  assert.deepEqual((await run()).choices, first.choices);
  assert.deepEqual(counts(), before);

  setup.now = new Date('2027-01-04T12:00:00Z');
  setup.fetch = (async () => Response.json({ hits: [] })) as typeof fetch;
  await assert.rejects(run(), /No photo passed/);
  for (const file of ['page.html', 'choices.json']) assert.equal(fileExists(join(folderOf('lisbon-pt-belem-tower'), file)), false);
});

test("strangers' words can't add anything to the page", async () => {
  const { page } = await setUp().run();
  assert.ok(!page.includes('<b>') && page.includes('Sample &#60;b&#62;Author'));
});

test('the keys are in no line and no file, and what Gemini gets has no hidden details', async () => {
  const { run, lines, asked } = setUp();
  const { folder } = await run();
  const files = readdirSync(join(folder, '..'), { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());
  const all = [...lines, ...files.map((entry) => readFileSync(join(entry.parentPath, entry.name), 'latin1'))].join('\n');
  for (const secret of [PIXABAY_KEY, GEMINI_KEY, 'Jane']) assert.ok(!all.includes(secret));
  const sent = JSON.parse(asked[0]).input.filter(({ type }: { type: string }) => type === 'image');
  assert.equal(sent.length, 1);
  assert.ok(!Buffer.from(sent[0].data, 'base64').includes('Jane'));
});

test('a JPEG loses its details and keeps its picture, and anything else is refused', () => {
  assert.deepEqual(withoutDetails(JPEG), Buffer.concat([START, part(0xe0, 'JFIF'), part(0xe2, 'colors'), PICTURE]));
  for (const wrong of ['', 'a PNG file']) assert.throws(() => withoutDetails(Buffer.from(wrong)), /not a JPEG/);
});

test('it says what is missing before it asks anyone', async () => {
  const { setup, searches } = setUp();
  await assert.rejects(findPhotos([], setup), /Say which city/);
  await assert.rejects(findPhotos(['--city', 'Zzqxv'], setup), /not in our city list/);
  await assert.rejects(findPhotos(LANDMARK, { ...setup, env: {} }), /SHORTS_MAX_USD_PER_SHORT is missing/);
  assert.equal(searches.length, 0);
});
