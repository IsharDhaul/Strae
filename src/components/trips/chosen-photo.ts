// The photo someone picked for a past trip. It is a copy of our own, kept on this iPhone and never
// sent anywhere (PRD rule 16), so it still shows if the original is deleted or photo access is off.
// Each account has its own folder, so signing in as someone else never shows it.

import { Directory, File, Paths } from 'expo-file-system';

const folderOf = (personId: string, tripId: string) => new Directory(Paths.document, 'trip-photos', personId, tripId);

// Named by when they were saved, so the last one is the newest.
const filesIn = (folder: Directory) =>
  folder.exists ? folder.list().sort((a, b) => a.name.localeCompare(b.name)) : [];

export async function readChosenPhoto(personId: string, tripId: string): Promise<string | null> {
  return filesIn(folderOf(personId, tripId)).at(-1)?.uri ?? null;
}

/** Replaces the one before. A new name each time, because pictures are remembered by their address. */
export async function saveChosenPhoto(personId: string, tripId: string, pickedUri: string): Promise<void> {
  const folder = folderOf(personId, tripId);
  folder.create({ intermediates: true, idempotent: true });
  const before = filesIn(folder);
  const picked = new File(pickedUri);
  await picked.copy(new File(folder, `${Date.now()}${picked.extension}`));
  // Only once the new one is safe.
  for (const old of before) old.delete();
}

export async function deleteChosenPhoto(personId: string, tripId: string): Promise<void> {
  const folder = folderOf(personId, tripId);
  if (folder.exists) folder.delete();
}
