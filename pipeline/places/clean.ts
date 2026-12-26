// Turns rows from Overture into our places: drops what a traveler can't use and merges the
// same place listed twice. No network or database here, so it can be tested with saved rows.

import { kindOf, type Kind } from './kinds.ts';

export type Area = {
  id: string;
  name: string;
  west: number;
  south: number;
  east: number;
  north: number;
  /** Famous places, named as Overture names them. The import fails if one is missing. */
  landmarks: string[];
};

export type OvertureRow = {
  id: string;
  name: string | null;
  latitude: number;
  longitude: number;
  category: string;
  confidence: number;
  status: string | null;
  address: string | null;
  website: string | null;
  sources: { dataset: string; recordId: string | null; updatedAt: string | null }[];
};

export type Place = {
  overtureId: string;
  foursquareId: string | null;
  areaId: string;
  name: string;
  latitude: number;
  longitude: number;
  kind: Kind;
  category: string;
  address: string | null;
  website: string | null;
  confidence: number;
  /** When a source last changed this record. It does not mean anyone checked the place then. */
  sourceUpdatedAt: string | null;
  /** The datasets we must credit for this place. */
  sources: string[];
};

const MIN_CONFIDENCE = 0.75;
/** Two places with the same name this close together are one place. */
const SAME_PLACE_METERS = 150;

export function cleanPlaces(rows: OvertureRow[], area: Area): Place[] {
  const places: Place[] = [];
  const keptByName = new Map<string, Place[]>();

  // Most trusted first, so a duplicate never replaces a better record.
  const sorted = [...rows].sort((a, b) => b.confidence - a.confidence || a.id.localeCompare(b.id));
  for (const row of sorted) {
    const name = row.name?.trim();
    const kind = kindOf(row.category);
    if (!name || !kind || row.confidence < MIN_CONFIDENCE || isClosed(row.status)) continue;

    const nameKey = normalizeName(name);
    const sameName = keptByName.get(nameKey) ?? [];
    if (sameName.some((place) => metersBetween(place, row) <= SAME_PLACE_METERS)) continue;

    const place: Place = {
      overtureId: row.id,
      foursquareId: row.sources.find((source) => source.dataset === 'Foursquare')?.recordId ?? null,
      areaId: area.id,
      name,
      latitude: row.latitude,
      longitude: row.longitude,
      kind,
      category: row.category,
      address: row.address,
      website: row.website,
      confidence: row.confidence,
      sourceUpdatedAt: row.sources.map((source) => source.updatedAt).filter((date) => date !== null).sort().at(-1) ?? null,
      sources: [...new Set(row.sources.map((source) => source.dataset))].sort(),
    };
    places.push(place);
    keptByName.set(nameKey, [...sameName, place]);
  }
  return places;
}

export function missingLandmarks(places: Place[], area: Area): string[] {
  const names = new Set(places.map((place) => normalizeName(place.name)));
  return area.landmarks.filter((landmark) => !names.has(normalizeName(landmark)));
}

function isClosed(status: string | null): boolean {
  return status === 'permanently_closed' || status === 'temporarily_closed';
}

export function normalizeName(name: string): string {
  const plain = name.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
  // Symbols-only names would all become the same empty key, so those keep their original text.
  return plain.replace(/[^\p{L}\p{N}]+/gu, ' ').trim() || plain;
}

export function metersBetween(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number },
): number {
  const metersPerDegree = 111_200;
  const north = (a.latitude - b.latitude) * metersPerDegree;
  const east = (a.longitude - b.longitude) * metersPerDegree * Math.cos((a.latitude * Math.PI) / 180);
  return Math.hypot(north, east);
}
