import { MapTest } from '@/components/map-test';

// Temporary, for F4: proves Mapbox works in our development build. Nothing in
// the app links here. Open strae://map-test from Safari on the iPhone. Delete
// it once S1's globe exists.
export default function MapTestScreen() {
  return <MapTest />;
}
