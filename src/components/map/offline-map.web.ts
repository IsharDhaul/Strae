import type { Bounds } from '@/components/map/route-line';

// There is no map in a browser, so there is nothing to keep.
export async function saveMap(_tripId: string, _bounds: Bounds, _again: boolean): Promise<void> {}
export async function deleteMap(_tripId: string): Promise<void> {}
