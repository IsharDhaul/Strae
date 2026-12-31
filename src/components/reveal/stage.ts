import { boundsOf, type Bounds, type Point } from '@/components/map/route-line';
import { cameraOver, type Camera, type Film } from '@/components/reveal/film';
import { space } from '@/constants/layout';

/** The screen a film is made for. */
export type Stage = {
  width: number;
  height: number;
  /** The safe area */
  top: number;
  bottom: number;
  /** What the plan's own map keeps clear at the top and bottom, so the reveal can end on its picture */
  plan: { top: number; bottom: number };
};

/** How the plan's map frames these places: straight down, north up. The film's last picture. */
export function planCamera(places: Point[], stage: Stage): Camera {
  // Not null: a film is only made when there is somewhere to go.
  const bounds = boundsOf(places) as Bounds;
  return cameraOver(bounds, { ...stage.plan, side: space.s40 }, stage);
}

/** The film opens on black, a breath, and its first picture comes up out of it. */
export const OPENS = { hold: 120, out: 380 } as const;

export const emptyFilm = (): Film => ({
  ms: 0,
  moves: [],
  faint: [],
  strokes: [],
  dots: [],
  words: [],
  blacks: [{ from: 0, to: OPENS.hold, fadeOut: OPENS.out }],
  ticks: [],
});
