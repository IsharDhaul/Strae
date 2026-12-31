import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';

import type { Area, Place } from './clean.ts';
import { checkSights } from './fix-sights.ts';

const area = (id: string): Area => ({ id, name: id, west: 9, south: 9, east: 11, north: 11, landmarks: [] });

const tower: Place = {
  overtureId: 'right',
  foursquareId: null,
  areaId: 'b-busy',
  name: 'Old Tower',
  latitude: 10,
  longitude: 10,
  kind: 'sight',
  category: 'monument',
  address: null,
  website: null,
  confidence: 0.9,
  sourceUpdatedAt: null,
  sources: ['meta'],
};
const wrongCopy: Place = { ...tower, overtureId: 'far', latitude: 10.05 };

const cell = (value: string) => ({ value });
const link = (id: string) => cell(`http://www.wikidata.org/entity/${id}`);
const towerRow = { item: link('Q1'), point: cell('Point(10 10)'), sitelinks: cell('40'), englishName: cell('Old Tower'), names: cell('Old Tower'), types: link('Q100') };

/** Two areas, the quiet one first, and a stand-in for Wikidata that answers each question in turn. */
function setUp(answers: (() => Response)[]) {
  const folder = mkdtempSync(join(tmpdir(), 'sights-'));
  for (const id of ['a-quiet', 'b-busy']) {
    writeFileSync(join(folder, `${id}.json`), JSON.stringify({ release: 'test-release', area: area(id), places: [tower, wrongCopy] }));
  }
  const warnings: string[] = [];
  let asked = 0;
  return {
    warnings,
    asked: () => asked,
    run: () =>
      checkSights({
        work: pathToFileURL(`${folder}/`),
        reviewed: [],
        log: () => {},
        warn: (line) => void warnings.push(line),
        fetch: (async () => {
          const answer = answers[asked++];
          assert.ok(answer, 'One question too many');
          return answer();
        }) as typeof fetch,
      }),
    checked: (id: string): { release: string; places: Place[] } | null => {
      const file = join(folder, 'checked', `${id}.json`);
      return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
    },
  };
}

const rows = (bindings: object[]) => () => Response.json({ results: { bindings } });
/** The tower, then which of its types are sights and which are areas. */
const busy = [rows([towerRow]), rows([{ type: link('Q100') }]), rows([])];

for (const [what, quiet] of [
  ['nothing there', [rows([])]],
  ['nothing that is a sight', [rows([towerRow]), rows([]), rows([])]],
] as const) {
  test(`an area where Wikidata has ${what} is saved with a warning, and the next is still checked`, async () => {
    const sights = setUp([...quiet, ...busy]);
    await sights.run();
    assert.equal(sights.asked(), quiet.length + busy.length);
    assert.equal(sights.warnings.length, 1);
    assert.match(sights.warnings[0], /^a-quiet: /);
    assert.equal(sights.checked('a-quiet')?.release, 'test-release');
    assert.deepEqual(sights.checked('a-quiet')?.places, [tower, wrongCopy]);
    assert.deepEqual(sights.checked('b-busy')?.places, [tower]);
  });
}

test('stops, and saves nothing, when Wikidata fails or does not answer', async () => {
  const failures: [() => Response, RegExp][] = [
    [() => new Response('', { status: 503 }), /did not answer: 503/],
    [() => { throw new Error('timed out'); }, /timed out/],
    [() => new Response('{"results": {"bindings": ['), /JSON/],
    [() => Response.json({}), /without results/],
  ];
  for (const [answer, message] of failures) {
    const sights = setUp([answer]);
    await assert.rejects(sights.run(), message);
    assert.equal(sights.checked('a-quiet'), null);
    assert.equal(sights.checked('b-busy'), null);
  }
});
