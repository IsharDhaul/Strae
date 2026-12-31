// Checks the famous sights in each imported area against Wikidata, which is free and needs no
// key. Reads places/work/<area>.json, which stays as it was, and saves the corrected places and
// a list of every change in places/work/checked/<area>.json. Also applies the reviewed list in
// places/wrong-copies.json, if there is one.
//
//   npm run places     first, to make the files this reads
//   npm run sights

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

import { missingLandmarks, type Area, type Place } from './clean.ts';
import { applyReviewed, fixSights, type FamousSight, type ReviewedCopy } from './sights.ts';

type Row = Record<string, { value: string } | undefined>;

// How many Wikipedias must cover a sight. Lower brings in minor places whose names are not unique.
const MIN_WIKIPEDIAS = 25;
const LANGUAGES = ['en', 'es', 'fr', 'it', 'pt', 'de', 'ca', 'ja'];

// Kinds of thing in Wikidata: structures, museums, parks, gardens, archaeological sites, squares,
// attractions, beaches, hills and zoos.
const SIGHT_TYPES = 'Q811979 Q33506 Q22698 Q1107656 Q839954 Q174782 Q570116 Q40080 Q54050 Q43501';
// Settlements, administrative areas, neighborhoods, islands, rivers, canals, roads and stations.
// Their pin could be anywhere, and other places carry their name.
const AREA_TYPES = 'Q486972 Q56061 Q123705 Q23442 Q4022 Q12284 Q34442 Q55488';

type Setup = {
  work: URL;
  reviewed: ReviewedCopy[];
  fetch: typeof fetch;
  log: (line: string) => void;
  warn: (line: string) => void;
};

/** Checks every area in the work folder, one after another. */
export async function checkSights({ work, reviewed, fetch, log, warn }: Setup): Promise<void> {
  const checked = new URL('./checked/', work);
  const files = existsSync(work) ? readdirSync(work).filter((file) => file.endsWith('.json')) : [];
  if (files.length === 0) throw new Error('Nothing to check yet. Run "npm run places" first.');
  mkdirSync(checked, { recursive: true });

  for (const file of files) {
    const { release, area, places }: { release: string; area: Area; places: Place[] } = JSON.parse(
      readFileSync(new URL(file, work), 'utf8'),
    );
    const sights = await famousSights(area, fetch);
    const count = sights.filter((sight) => sight.isSight).length;
    // A small area may have nothing that famous. A failed question throws before this.
    if (count === 0) warn(`${area.name}: Wikidata has no famous sights here, so the automatic check changes nothing.`);
    const automatic = fixSights(places, sights);
    const byHand = applyReviewed(automatic.places, reviewed, sights);
    const fixed = { places: byHand.places, changes: [...automatic.changes, ...byHand.changes] };
    const missing = missingLandmarks(fixed.places, area);
    if (missing.length > 0) throw new Error(`${area.name} lost its landmarks: ${missing.join(', ')}`);
    writeFileSync(
      new URL(file, checked),
      JSON.stringify({ release, area, changes: fixed.changes, places: fixed.places }, null, 1) + '\n',
    );
    const moved = fixed.changes.filter((change) => change.action === 'moved').length;
    log(`${area.name}: ${count} sights, moved ${moved}, removed ${fixed.changes.length - moved}`);
  }
}

async function famousSights(area: Area, fetcher: typeof fetch): Promise<FamousSight[]> {
  const languages = LANGUAGES.map((language) => `"${language}"`).join(', ');
  const rows = await askWikidata(fetcher, `
    SELECT ?item ?point ?sitelinks (SAMPLE(?english) AS ?englishName)
      (GROUP_CONCAT(DISTINCT ?type; separator=" ") AS ?types)
      (GROUP_CONCAT(DISTINCT ?name; separator="\\t") AS ?names)
      (GROUP_CONCAT(DISTINCT ?alias; separator="\\t") AS ?aliases)
    WHERE {
      SERVICE wikibase:box {
        ?item wdt:P625 ?point.
        bd:serviceParam wikibase:cornerSouthWest "Point(${area.west} ${area.south})"^^geo:wktLiteral.
        bd:serviceParam wikibase:cornerNorthEast "Point(${area.east} ${area.north})"^^geo:wktLiteral.
      }
      ?item wikibase:sitelinks ?sitelinks.
      FILTER(?sitelinks >= ${MIN_WIKIPEDIAS})
      { ?item wdt:P31 ?type }
      UNION
      { ?item rdfs:label ?english. FILTER(LANG(?english) = "en") }
      UNION
      { ?item rdfs:label ?name. FILTER(LANG(?name) IN (${languages})) }
      UNION
      { ?item skos:altLabel ?alias. FILTER(LANG(?alias) IN (${languages})) }
    } GROUP BY ?item ?point ?sitelinks`);
  // Nothing to ask the types of.
  if (rows.length === 0) return [];

  const typesOf = (row: Row) => split(row.types, ' ').map(lastPart);
  const sightTypes = await typesUnder(fetcher, rows.flatMap(typesOf));

  const sights = new Map<string, FamousSight>();
  for (const row of rows) {
    const id = lastPart(row.item!.value);
    const coordinates = /^Point\((\S+) (\S+)\)$/.exec(row.point!.value);
    // Some items list two points. The first is enough.
    if (!coordinates || sights.has(id)) continue;
    const types = typesOf(row);
    sights.set(id, {
      wikidataId: id,
      isSight: types.some((type) => sightTypes.sights.has(type)) && !types.some((type) => sightTypes.areas.has(type)),
      englishName: row.englishName?.value ?? '',
      names: split(row.names, '\t'),
      aliases: split(row.aliases, '\t'),
      wikipedias: Number(row.sitelinks!.value),
      longitude: Number(coordinates[1]),
      latitude: Number(coordinates[2]),
    });
  }
  return [...sights.values()];
}

/**
 * Which of these types are kinds of sight, and which are kinds of area. Only looks a few steps
 * up, because Wikidata's longer chains go wrong: they make a castle an administrative area.
 */
async function typesUnder(fetcher: typeof fetch, types: string[]): Promise<{ sights: Set<string>; areas: Set<string> }> {
  const list = (ids: string[]) => ids.map((id) => `wd:${id}`).join(' ');
  const under = async (parents: string, path: string) => {
    const rows = await askWikidata(fetcher, `
      SELECT DISTINCT ?type WHERE {
        VALUES ?type { ${list([...new Set(types)])} }
        VALUES ?parent { ${list(parents.split(' '))} }
        ?type ${path} ?parent.
      }`);
    return new Set(rows.map((row) => lastPart(row.type!.value)));
  };
  return {
    sights: await under(SIGHT_TYPES, 'wdt:P279?/wdt:P279?/wdt:P279?'),
    areas: await under(AREA_TYPES, 'wdt:P279?/wdt:P279?'),
  };
}

async function askWikidata(fetcher: typeof fetch, query: string): Promise<Row[]> {
  const response = await fetcher('https://query.wikidata.org/sparql', {
    method: 'POST',
    headers: { Accept: 'application/sparql-results+json', 'User-Agent': 'places-import/1.0' },
    body: new URLSearchParams({ query }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) throw new Error(`Wikidata did not answer: ${response.status}`);
  const result = (await response.json()) as { results?: { bindings?: Row[] } };
  // Without the list, an empty answer would look like an area with no sights.
  if (!Array.isArray(result.results?.bindings)) throw new Error('Wikidata sent an answer without results');
  return result.results.bindings;
}

function split(cell: { value: string } | undefined, separator: string): string[] {
  return cell?.value ? cell.value.split(separator) : [];
}

function lastPart(link: string): string {
  return link.split('/').at(-1)!;
}

if (import.meta.main) {
  const reviewedFile = new URL('./wrong-copies.json', import.meta.url);
  const reviewed: ReviewedCopy[] = existsSync(reviewedFile) ? JSON.parse(readFileSync(reviewedFile, 'utf8')) : [];
  if (reviewed.length === 0) console.warn('No places/wrong-copies.json, so only the automatic check runs.');
  await checkSights({ work: new URL('./work/', import.meta.url), reviewed, fetch, log: console.log, warn: console.warn });
}
