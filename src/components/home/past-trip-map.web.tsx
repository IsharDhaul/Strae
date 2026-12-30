import { MapNote } from '@/components/map/map-note';
import type { City } from '@/lib/shapes';

// Mapbox only runs on iPhone, as in src/components/map/trip-map.web.tsx.
export function PastTripMap(_: { cities: City[] }) {
  return <MapNote>The map only runs on iPhone.</MapNote>;
}
