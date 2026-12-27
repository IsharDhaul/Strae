import { MapNote } from '@/components/map/map-note';
import type { TripMapProps } from '@/components/map/trip-map-types';

// @rnmapbox/maps needs an extra package to run in a browser, and we only ship on iPhone, so the web
// version never imports it.
export function TripMap(_: TripMapProps) {
  return <MapNote>The map only runs on iPhone.</MapNote>;
}
