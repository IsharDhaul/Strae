import type { SavedTrip } from '@/components/trip/saved-trip';
import type { Trip } from '@/lib/shapes';

// We only ship on iPhone. In a browser the copy lasts until the page is reloaded.
const saved = new Map<string, SavedTrip>();

export async function saveTrip(personId: string, trip: Trip): Promise<void> {
  saved.set(`${personId} ${trip.id}`, { savedAt: new Date().toISOString(), trip });
}

export async function readSavedTrip(personId: string, tripId: string): Promise<SavedTrip | null> {
  return saved.get(`${personId} ${tripId}`) ?? null;
}

export async function deleteSavedTrip(personId: string, tripId: string): Promise<void> {
  saved.delete(`${personId} ${tripId}`);
}
