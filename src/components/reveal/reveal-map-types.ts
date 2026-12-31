import type { Camera, Frame, Move } from '@/components/reveal/film';

export type RevealMapProps = {
  /** The camera's newest order. It starts on it when `moveIndex` changes */
  move: Move;
  moveIndex: number;
  /** Where the camera is this frame. Only a browser needs it: the iPhone's map moves by itself */
  camera: Camera;
  frame: Pick<Frame, 'faint' | 'drawn' | 'head' | 'dots'>;
  onReady: () => void;
  onFailed: () => void;
};
