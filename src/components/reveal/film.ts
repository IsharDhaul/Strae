// A reveal written out as a film: what the camera does, what is drawn and what is said, each with its
// time in milliseconds. The player shows the frame for any moment of it. Nothing here touches the
// map, so a film can be checked without an iPhone.

import type { Bounds, Point } from '@/components/map/route-line';
import { travelled } from '@/components/reveal/scenes';

export type Camera = {
  center: Point;
  zoom: number;
  /** Points of screen kept clear, so the centre sits in what is left */
  padding: { top: number; bottom: number; side: number };
};

export type Move = { at: number; ms: number; to: Camera; curve: 'cut' | 'ease' };

type Timed = { from: number; to: number };

/**
 * A line the traveller goes along. An unseen one moves the traveller and draws nothing: a change from
 * station to pier, or a stretch whose way the plan doesn't know.
 */
export type Stroke = Timed & { id: string; line: Point[]; isUnseen?: boolean };
/** A way printed faintly before it is travelled. */
export type Faint = { line: Point[]; isDashed: boolean };
export type Dot = { id: string; at: Point; from: number };

export type Words = Timed & {
  id: string;
  /** A small line of time above the name */
  over: string | null;
  title: string;
  /** What VoiceOver says when these words come up. Empty says nothing */
  spoken: string;
};

/** The screen is black from `from` to `to`, fading over `fadeOut` after. */
export type Black = Timed & { fadeOut: number };

export type Film = {
  ms: number;
  moves: Move[];
  faint: Faint[];
  strokes: Stroke[];
  dots: Dot[];
  words: Words[];
  blacks: Black[];
  /** A soft tick each time the traveller reaches a stop */
  ticks: number[];
};

export type Frame = {
  move: number;
  faint: Faint[];
  drawn: Point[][];
  head: Point | null;
  dots: Dot[];
  black: number;
  words: { words: Words; opacity: number }[];
};

/** Names change quickly, so they come and go quickly. */
const WORDS_IN = 160;
const WORDS_OUT = 100;

const clamp = (value: number) => Math.min(1, Math.max(0, value));

export function frameAt(film: Film, t: number): Frame {
  const started = film.strokes.filter((stroke) => stroke.from <= t);
  const gone = started.map((stroke) => travelled(stroke.line, covered(clamp((t - stroke.from) / (stroke.to - stroke.from)))));
  const dots = film.dots.filter((dot) => dot.from <= t);

  return {
    move: Math.max(0, film.moves.findLastIndex((move) => move.at <= t)),
    faint: film.faint,
    drawn: gone.filter((_, index) => !started[index].isUnseen),
    head: headOf(started.at(-1), gone.at(-1), dots),
    dots,
    black: Math.max(0, ...film.blacks.map(({ from, to, fadeOut }) => (t < from ? 0 : t <= to ? 1 : clamp(1 - (t - to) / fadeOut)))),
    // One name goes before the next comes, so two are never read through each other.
    words: film.words
      .filter(({ from, to }) => from <= t && t < to + WORDS_OUT)
      .map((words) => ({
        words,
        opacity: Math.min(clamp((t - words.from - WORDS_OUT) / WORDS_IN), clamp(1 - (t - words.to) / WORDS_OUT)),
      })),
  };
}

/** Where the traveller is: the end of the newest line, or a place reached since that line set off. */
function headOf(stroke: Stroke | undefined, drawn: Point[] | undefined, dots: Dot[]): Point | null {
  const reached = dots.reduce<Dot | null>((newest, dot) => (newest && newest.from > dot.from ? newest : dot), null);
  if (stroke && drawn && (!reached || reached.from <= stroke.to)) return drawn.at(-1) ?? null;
  return reached?.at ?? null;
}

// ---------- How things move ----------

/** A cubic Bézier from (0, 0) to (1, 1) through (x1, 0) and (x2, 1), read at a share of its time. */
function along(x1: number, x2: number, share: number): number {
  // Exact at both ends, so a line travelled is the whole line.
  if (share <= 0) return 0;
  if (share >= 1) return 1;
  const x = (u: number) => 3 * (1 - u) ** 2 * u * x1 + 3 * (1 - u) * u ** 2 * x2 + u ** 3;
  // Solved for the moment by halving, which is plenty here.
  let [low, high] = [0, 1];
  for (let i = 0; i < 24; i++) {
    const middle = (low + high) / 2;
    if (x(middle) < share) low = middle;
    else high = middle;
  }
  const u = (low + high) / 2;
  return 3 * (1 - u) * u ** 2 + u ** 3;
}

/**
 * How much of its line the traveller has covered, a share of the way through its time. Never at one
 * even speed: it pulls away, runs, and takes longer to settle into a place than it took to leave.
 */
export const covered = (share: number) => along(0.4, 0.2, share);

/** How far through its time the traveller has covered `share` of its line: the curve above, read backwards. */
export function momentCovered(share: number): number {
  let [low, high] = [0, 1];
  for (let i = 0; i < 24; i++) {
    const middle = (low + high) / 2;
    if (covered(middle) < share) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

// ---------- The camera ----------

/** Metres to a point of screen at zoom 0 on the equator, as Mapbox counts zoom. */
const METERS_PER_POINT = 78_271.517;

/** The zoom at which `meters` of ground fill `points` of screen. */
function zoomFor(meters: number, points: number, latitude: number): number {
  return Math.log2((METERS_PER_POINT * Math.cos((latitude * Math.PI) / 180) * points) / Math.max(meters, 1));
}

type Screen = { width: number; height: number };

/** Straight down, north up, with a box of ground fitted into the part of the screen left clear. */
export function cameraOver({ ne, sw }: Bounds, padding: Camera['padding'], screen: Screen): Camera {
  const center: Point = [(ne[0] + sw[0]) / 2, (ne[1] + sw[1]) / 2];
  const across = (ne[0] - sw[0]) * 111_320 * Math.cos((center[1] * Math.PI) / 180);
  const down = (ne[1] - sw[1]) * 110_540;
  const zoom = Math.min(
    zoomFor(across, screen.width - padding.side * 2, center[1]),
    zoomFor(down, screen.height - padding.top - padding.bottom, center[1]),
    // One place alone is not zoomed all the way in.
    17,
  );
  return { center, zoom, padding };
}

/** Where the camera is at a moment. The iPhone's map moves by itself; this is for anything that can't. */
export function cameraAt(film: Film, t: number): Camera {
  const index = Math.max(0, film.moves.findLastIndex((move) => move.at <= t));
  const { at, ms, to, curve } = film.moves[index];
  if (index === 0 || curve === 'cut' || t >= at + ms) return to;
  const from = cameraAt(film, at - 1);
  // The curve iOS calls "ease in and out", which is how the iPhone's map moves its camera.
  const share = along(0.42, 0.58, clamp((t - at) / ms));
  const mix = (a: number, b: number) => a + (b - a) * share;
  return {
    center: [mix(from.center[0], to.center[0]), mix(from.center[1], to.center[1])],
    zoom: mix(from.zoom, to.zoom),
    padding: {
      top: mix(from.padding.top, to.padding.top),
      bottom: mix(from.padding.bottom, to.padding.bottom),
      side: mix(from.padding.side, to.padding.side),
    },
  };
}
