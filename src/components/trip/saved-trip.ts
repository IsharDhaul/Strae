// The copy of a trip kept on this iPhone for when there is no signal (R39). Each account has its own
// folder, so signing in as someone else never opens it.

import { Directory, File, Paths } from 'expo-file-system';

import type { Timestamp, Trip } from '@/lib/shapes';

export type SavedTrip = { savedAt: Timestamp; trip: Trip };

/** Raise this when `Trip` changes shape, so an old copy is ignored and not misread. */
const VERSION = 1;

const folderOf = (personId: string) => new Directory(Paths.document, 'saved-trips', personId);
const fileOf = (personId: string, tripId: string) => new File(folderOf(personId), `${tripId}.json`);

export async function saveTrip(personId: string, trip: Trip): Promise<void> {
  folderOf(personId).create({ intermediates: true, idempotent: true });
  const file = fileOf(personId, trip.id);
  file.create({ overwrite: true });
  await file.write(JSON.stringify({ version: VERSION, savedAt: new Date().toISOString(), trip }));
}

export async function readSavedTrip(personId: string, tripId: string): Promise<SavedTrip | null> {
  const file = fileOf(personId, tripId);
  if (!file.exists) return null;
  try {
    const { version, savedAt, trip } = JSON.parse(await file.text());
    return version === VERSION ? { savedAt, trip } : null;
  } catch (error) {
    // Cut off halfway through a save. There is nothing in it to show.
    console.error(error);
    return null;
  }
}

export async function deleteSavedTrip(personId: string, tripId: string): Promise<void> {
  const file = fileOf(personId, tripId);
  if (file.exists) file.delete();
}
