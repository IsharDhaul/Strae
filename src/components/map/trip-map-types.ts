import type { Bounds, Point } from '@/components/map/route-line';

export type MapPin = {
  id: string;
  number: number;
  /** Read aloud */
  label: string;
  at: Point;
  /** An 18+ stop: drawn quieter, and it opens nothing (11.11) */
  isHidden: boolean;
};

export type TripMapProps = {
  pins: MapPin[];
  /** The way between two stops, one line each */
  routes: Point[][];
  /** What to show. It moves there when this changes */
  bounds: Bounds;
  /** How much of the map the buttons cover at the top, and the sheet at its lowest covers below */
  padding: { top: number; bottom: number };
  /** How far the sheet reaches up now, so the map's credits sit above it */
  creditsBottom: number;
  onPressPin: (id: string) => void;
};
