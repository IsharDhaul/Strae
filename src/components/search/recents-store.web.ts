const key = (personId: string) => `recent-searches.${personId}`;

export async function readRecents(personId: string): Promise<string | null> {
  return localStorage.getItem(key(personId));
}

export async function writeRecents(personId: string, text: string): Promise<void> {
  localStorage.setItem(key(personId), text);
}
