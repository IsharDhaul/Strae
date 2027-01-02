// Deletes what this iPhone keeps about one account, once that account is deleted. Signing out keeps all
// of it. The folders are made in components/trip/saved-trip.ts, components/trips/chosen-photo.ts and
// components/search/recents-store.ts, and the maps in components/map/offline-map.ts.

import Mapbox from '@rnmapbox/maps';
import { Directory, File, Paths } from 'expo-file-system';

import { forgetHome } from './home';
import { forgetInvite } from './pending-invite';

export async function forgetPerson(personId: string): Promise<void> {
  const savedTrips = new Directory(Paths.document, 'saved-trips', personId);
  const steps = [
    () => forgetHome(personId),
    forgetInvite,
    // Before the saved trips, which say whose maps these are.
    () => deleteMaps(savedTrips),
    () => deleteIfThere(savedTrips),
    () => deleteIfThere(new Directory(Paths.document, 'trip-photos', personId)),
    () => deleteIfThere(new File(Paths.document, 'recent-searches', `${personId}.json`)),
  ];
  for (const step of steps) {
    try {
      await step();
    } catch (error) {
      // The account is already gone, so one that fails must not stop the rest.
      console.error('Something of a deleted account is still on this phone', error);
    }
  }
}

async function deleteMaps(savedTrips: Directory): Promise<void> {
  if (!savedTrips.exists) return;
  for (const { name } of savedTrips.list()) {
    const map = `trip-${name.replace(/\.json$/, '')}`;
    if (await Mapbox.offlineManager.getPack(map)) await Mapbox.offlineManager.deletePack(map);
  }
}

function deleteIfThere(item: Directory | File): void {
  if (item.exists) item.delete();
}
