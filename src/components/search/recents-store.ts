// Recent searches, as text, in a file on this iPhone. They never go to the server: what someone
// looks up is theirs. Each account has its own file.

import { Directory, File, Paths } from 'expo-file-system';

const folder = () => new Directory(Paths.document, 'recent-searches');
const fileOf = (personId: string) => new File(folder(), `${personId}.json`);

export async function readRecents(personId: string): Promise<string | null> {
  const file = fileOf(personId);
  return file.exists ? file.text() : null;
}

export async function writeRecents(personId: string, text: string): Promise<void> {
  folder().create({ intermediates: true, idempotent: true });
  const file = fileOf(personId);
  file.create({ overwrite: true });
  await file.write(text);
}
