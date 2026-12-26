// Finds copies of a famous sight that Overture puts in the wrong spot. Overture's confidence
// says a place exists, not that it is in the right place, so one tower can be listed several
// times across its city. Wikidata knows where the real one is.
//
// If a copy is already at the real spot, copies elsewhere are removed. If none is, or
// none there has a name in English, the best copy is moved there. No network here, so it can be tested with saved data.

import { metersBetween, normalizeName, type Place } from './clean.ts';
import type { Kind } from './kinds.ts';

export type FamousSight = {
  wikidataId: string;
  /** False for a district, a company or an event. It is never compared, but a name it shares is not used. */
  isSight: boolean;
  /** The name in English, which most of our users would look for. */
  englishName: string;
  /** The name in several languages. */
  names: string[];
  /** Other names people use. */
  aliases: string[];
  /** How many languages of Wikipedia and its sister sites cover it: a measure of fame. */
  wikipedias: number;
  latitude: number;
  longitude: number;
};

export type SightChange = {
  action: 'removed' | 'moved';
  overtureId: string;
  name: string;
  metersOff: number;
  wikidataId: string;
};

/** A wrong copy a person or Claude picked out by reading the names, which fixSights can't be sure about. */
export type ReviewedCopy = {
  overtureId: string;
  /** The sight it is a copy of. */
  wikidataId: string;
  action: 'remove' | 'move';
};

// A restaurant called "Colosseum" is a real restaurant, so only these can be a copy of a sight.
const sightKinds: ReadonlySet<Kind> = new Set<Kind>(['sight', 'culture', 'worship', 'outdoors', 'fun']);
/** Many real churches share a name, so a place of worship is only compared with very famous ones. */
const MIN_WIKIPEDIAS_WORSHIP = 50;
/** Shorter names, such as "The Tower", are too common to say which sight is meant. */
const MIN_LATIN_NAME_LENGTH = 7;
const NEAR_METERS = 500;
/** A park's pin can be anywhere inside it. */
const NEAR_METERS_OUTDOORS = 2500;

export function fixSights(places: Place[], sights: FamousSight[]): { places: Place[]; changes: SightChange[] } {
  const copiesBySight = new Map<FamousSight, Place[]>();
  const sightsByName = indexByName(sights, (sight) => [...sight.names, ...sight.aliases]);
  const worshipByName = indexByName(
    sights.filter((sight) => sight.wikipedias >= MIN_WIKIPEDIAS_WORSHIP),
    (sight) => sight.names,
  );
  for (const place of places) {
    if (!sightKinds.has(place.kind)) continue;
    const byName = place.kind === 'worship' ? worshipByName : sightsByName;
    const sight = byName.get(nameKey(place.name)) ?? byName.get(nameKey(firstPart(place.name)));
    if (sight) copiesBySight.set(sight, [...(copiesBySight.get(sight) ?? []), place]);
  }

  const replacements = new Map<Place, Place | null>();
  const changes: SightChange[] = [];
  for (const [sight, copies] of copiesBySight) {
    const far = copies.filter((copy) => !isNear(copy, sight));
    const near = copies.filter((copy) => !far.includes(copy));
    const label = nameKey(sight.englishName);
    const hasEnglishName = (copy: Place) => label !== '' && nameKey(copy.name).includes(label);
    // The only copy in the right spot may be in a language our users can't read.
    const needsMove = near.length === 0 || (!near.some(hasEnglishName) && far.some(hasEnglishName));
    // A plain name first, so people don't see "Old Tower, Town Country".
    const isPlain = (copy: Place) => Number(firstPart(copy.name) === copy.name);
    const best = [...far].sort(
      (a, b) =>
        Number(hasEnglishName(b)) - Number(hasEnglishName(a)) ||
        isPlain(b) - isPlain(a) ||
        b.confidence - a.confidence,
    )[0];
    for (const copy of far) {
      const move = needsMove && copy === best;
      replacements.set(copy, move ? movedTo(sight, copy) : null);
      changes.push({
        action: move ? 'moved' : 'removed',
        overtureId: copy.overtureId,
        name: copy.name,
        metersOff: Math.round(metersBetween(copy, sight)),
        wikidataId: sight.wikidataId,
      });
    }
  }

  return {
    places: places.map((place) => replacements.get(place) ?? place).filter((place) => replacements.get(place) !== null),
    changes,
  };
}

/** Removes or moves the copies on the reviewed list. A copy that is no longer in the data is skipped. */
export function applyReviewed(
  places: Place[],
  reviewed: ReviewedCopy[],
  sights: FamousSight[],
): { places: Place[]; changes: SightChange[] } {
  const reviewedById = new Map(reviewed.map((copy) => [copy.overtureId, copy]));
  const sightsById = new Map(sights.map((sight) => [sight.wikidataId, sight]));
  const changes: SightChange[] = [];
  const kept: Place[] = [];
  for (const place of places) {
    const copy = reviewedById.get(place.overtureId);
    const sight = copy && sightsById.get(copy.wikidataId);
    if (!copy || !sight) {
      kept.push(place);
      continue;
    }
    if (copy.action === 'move') kept.push(movedTo(sight, place));
    changes.push({
      action: copy.action === 'move' ? 'moved' : 'removed',
      overtureId: place.overtureId,
      name: place.name,
      metersOff: Math.round(metersBetween(place, sight)),
      wikidataId: sight.wikidataId,
    });
  }
  return { places: kept, changes };
}

/** The address belongs to the wrong spot, so it goes. */
function movedTo({ latitude, longitude }: FamousSight, copy: Place): Place {
  return { ...copy, latitude, longitude, address: null, sources: [...copy.sources, 'Wikidata'] };
}

/** A name two of them share, such as a district and its station, can't say which one is meant, so it is skipped. */
function indexByName(sights: FamousSight[], namesOf: (sight: FamousSight) => string[]): Map<string, FamousSight> {
  const byName = new Map<string, FamousSight | null>();
  for (const sight of sights) {
    for (const name of new Set(namesOf(sight).map(nameKey))) {
      if (/^[a-z0-9 ]*$/.test(name) && name.length < MIN_LATIN_NAME_LENGTH) continue;
      byName.set(name, byName.has(name) ? null : sight);
    }
  }
  return new Map([...byName].filter((entry): entry is [string, FamousSight] => entry[1]?.isSight === true));
}

function nameKey(name: string): string {
  return normalizeName(name).replace(/^the /, '');
}

/** "Old Tower, Town Country" and "Old Tower - Town" name the sight before the mark. */
function firstPart(name: string): string {
  return name.split(/,| [-–|] |\(/)[0];
}

function isNear(place: Place, sight: FamousSight): boolean {
  return metersBetween(place, sight) <= (place.kind === 'outdoors' ? NEAR_METERS_OUTDOORS : NEAR_METERS);
}
