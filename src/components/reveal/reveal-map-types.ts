import type { Scene } from '@/components/reveal/scenes';

export type RevealMapProps = {
  scene: Scene;
  /** Which stretch is being travelled */
  hop: number;
  /** Zero while the map moves in, then how long this stretch takes to draw */
  drawMs: number;
  /** The stretch has been travelled and the traveller waits at its end */
  hasArrived: boolean;
  onReady: () => void;
  onFailed: () => void;
};
