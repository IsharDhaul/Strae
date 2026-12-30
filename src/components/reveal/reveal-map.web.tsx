import { useEffect } from 'react';

import { MapNote } from '@/components/map/map-note';
import type { RevealMapProps } from '@/components/reveal/reveal-map-types';

// The map only runs on iPhone. In a browser the reveal still plays its cards, to check the order.
export function RevealMap({ onReady }: RevealMapProps) {
  useEffect(onReady, [onReady]);
  return <MapNote>The map only runs on iPhone.</MapNote>;
}
