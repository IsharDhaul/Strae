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

export const emptyFilm = (): Film => ({
  ms: 0,
  moves: [],
  cuts: [],
  faint: [],
  strokes: [],
  dots: [],
  words: [],
  // It opens on black, and the first picture comes up out of it.
  blacks: [{ from: 0, to: OPENING, fadeIn: 0, fadeOut: DIP.out }],
  ticks: [],
  raised: null,
  caption: null,
});

/** A cut through black: down, a breath, and up again on the next picture. */
export const DIP = { in: 500, hold: 350, out: 900 } as const;
const OPENING = 600;

/** Adds a cut through black to `camera`, starting at `t`. Returns when the next picture starts to show. */
export function dipTo(film: Film, t: number, camera: Camera): number {
  const dark = t + DIP.in;
  film.blacks.push({ from: dark, to: dark + DIP.hold, fadeIn: DIP.in, fadeOut: DIP.out });
  film.moves.push({ at: dark, ms: 0, to: camera, curve: 'cut' });
  film.cuts.push(dark);
  return dark + DIP.hold;
}
