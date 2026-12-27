// Keeps the map around a trip's stops on this iPhone, for when there is no signal (R39).

import Mapbox from '@rnmapbox/maps';

import type { Bounds } from '@/components/map/route-line';
import { hasMapToken } from '@/components/map/token';

const nameOf = (tripId: string) => `trip-${tripId}`;

// From the whole city down to single streets. Mapbox draws closer zooms from the last one.
const FARTHEST = 10;
const CLOSEST = 16;

/** Finishes when all of it is on the phone. With `again` false, a map that is already there is kept. */
export async function saveMap(tripId: string, { ne, sw }: Bounds, again: boolean): Promise<void> {
  if (!hasMapToken) throw new Error('No public Mapbox token');
  const name = nameOf(tripId);
  if (await Mapbox.offlineManager.getPack(name)) {
    if (!again) return;
    await Mapbox.offlineManager.deletePack(name);
  }
  await new Promise<void>((resolve, reject) => {
    Mapbox.offlineManager
      .createPack(
        { name, styleURL: Mapbox.StyleURL.Dark, bounds: [ne, sw], minZoom: FARTHEST, maxZoom: CLOSEST },
        (_, { percentage }) => {
          if (percentage === 100) resolve();
        },
        (_, { message }) => reject(new Error(message)),
      )
      .catch(reject);
  });
}

export async function deleteMap(tripId: string): Promise<void> {
  const name = nameOf(tripId);
  if (await Mapbox.offlineManager.getPack(name)) await Mapbox.offlineManager.deletePack(name);
}
