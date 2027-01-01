// We only ship on iPhone. In a browser the photo lasts until the page is reloaded.
const chosen = new Map<string, string>();
const keyOf = (personId: string, tripId: string) => `${personId} ${tripId}`;

export async function readChosenPhoto(personId: string, tripId: string): Promise<string | null> {
  return chosen.get(keyOf(personId, tripId)) ?? null;
}

export async function saveChosenPhoto(personId: string, tripId: string, pickedUri: string): Promise<void> {
  chosen.set(keyOf(personId, tripId), pickedUri);
}

export async function deleteChosenPhoto(personId: string, tripId: string): Promise<void> {
  chosen.delete(keyOf(personId, tripId));
}
