import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import type { Area } from '../../places/clean.ts';
import { saveJson } from '../lib/files.ts';
import type { SavedPlaces } from '../lib/places.ts';

/** A city for tests, because every stage that looks at clips needs to know where home is. */
export const SAMPLE_AREA: Area = { id: 'sample', name: 'New York', west: -74.03, south: 40.69, east: -73.93, north: 40.81, landmarks: ['Brooklyn Bridge', 'Empire State Building'] };

/** Saves the sample city where a stage looks for places, and returns that folder. */
export function samplePlaces(root: string, places: Partial<SavedPlaces['places'][number]>[] = []): string {
  const folder = join(root, 'places');
  mkdirSync(folder, { recursive: true });
  saveJson(join(folder, 'sample.json'), { area: SAMPLE_AREA, places });
  return folder;
}
