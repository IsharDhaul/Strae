// A reveal written out as a film: what the camera does, what is drawn and what is said, each with its
// time in milliseconds. Both versions make one of these from a plan, and the player shows the frame
// for any moment of it. Nothing here touches the map, so a film can be checked without an iPhone.

import type { Bounds, Point } from '@/components/map/route-line';
import { travelled } from '@/components/reveal/scenes';

export type Camera = {
  center: Point;
  zoom: number;
  /** Degrees the camera leans back from straight down */
  pitch: number;
  /** The compass direction at the top of the screen */
  heading: number;
  /** Points of screen kept clear, so the centre sits in what is left */
  padding: { top: number; bottom: number; side: number };
};

export type Move = { at: number; ms: number; to: Camera; curve: 'cut' | 'linear' | 'ease' };

type Timed = { from: number; to: number };

/**
 * A line the traveller goes along. It draws at a constant speed, or eased when the camera travels
 * with it, so the two stay together. An unseen one moves the traveller and draws nothing: a change
 * from station to pier, or a stretch whose way the plan doesn't know.
 */
export type Stroke = Timed & { id: string; scene: number; line: Point[]; curve: 'linear' | 'ease'; isUnseen?: boolean };
/** A way printed faintly before it is travelled. */
export type Faint = { scene: number; line: Point[]; isDashed: boolean };
export type Dot = { id: string; scene: number; at: Point; from: number };
export type Row = { at: number; time: string | null; text: string };

export type Words = Timed & {
  id: string;
  /** A small line of time above the title */
  over: string | null;
  title: string;
  /** A quiet title, for a place passed on the way */
  isPassing?: boolean;
  /** Set at the foot of the screen, for when the traveller rides near the top */
  isLow?: boolean;
  under: string | null;
  rows: Row[];
  /** What VoiceOver says when these words come up */
  spoken: string;
};

/** The screen is black from `from` to `to`, fading over `fadeIn` before and `fadeOut` after. */
export type Black = Timed & { fadeIn: number; fadeOut: number };

export type Film = {
  ms: number;
  moves: Move[];
  /** When each scene after the first begins. What an earlier scene drew is gone by then */
  cuts: number[];
  faint: Faint[];
  strokes: Stroke[];
  dots: Dot[];
  words: Words[];
  blacks: Black[];
  /** A soft tick each time the traveller reaches a stop */
  ticks: number[];
  /** Buildings stand up between these times. Null keeps the map flat */
  raised: Timed | null;
  /** Plain ground for the words, from `top` points down to the foot of the screen, until `until` */
  caption: { top: number; until: number } | null;
};

export type Frame = {
  move: number;
  faint: Faint[];
  drawn: Point[][];
  head: Point | null;
  dots: Dot[];
  black: number;
  words: { words: Words; opacity: number }[];
  /** 0 flat, 1 standing */
  raised: number;
  /** How solid the words' ground is */
  caption: number;
};

const WORDS_IN = 600;
const WORDS_OUT = 450;
export const ROW_IN = 450;
const RAISE = 1200;

const clamp = (value: number) => Math.min(1, Math.max(0, value));

export function frameAt(film: Film, t: number): Frame {
  const scene = film.cuts.filter((cut) => cut <= t).length;
  const started = film.strokes.filter((stroke) => stroke.scene === scene && stroke.from <= t);
  const gone = started.map((stroke) => {
    const share = clamp((t - stroke.from) / (stroke.to - stroke.from));
    return travelled(stroke.line, stroke.curve === 'ease' ? eased(share) : share);
  });
  const drawn = gone.filter((_, index) => !started[index].isUnseen);
  const dots = film.dots.filter((dot) => dot.scene === scene && dot.from <= t);

  return {
    move: Math.max(0, film.moves.findLastIndex((move) => move.at <= t)),
    faint: film.faint.filter((faint) => faint.scene === scene),
    drawn,
    head: headOf(started.at(-1), gone.at(-1), dots),
    dots,
    black: Math.max(
      0,
      ...film.blacks.map(({ from, to, fadeIn, fadeOut }) =>
        t < from ? clamp(1 - (from - t) / fadeIn) : t <= to ? 1 : clamp(1 - (t - to) / fadeOut),
      ),
    ),
    words: film.words
      .filter(({ from, to }) => from <= t && t < to)
      .map((words) => ({ words, opacity: Math.min(clamp((t - words.from) / WORDS_IN), clamp((words.to - t) / WORDS_OUT)) })),
    raised: film.raised ? Math.min(clamp((t - film.raised.from) / RAISE), clamp((film.raised.to - t) / RAISE)) : 0,
    caption: film.caption ? clamp((film.caption.until - t) / WORDS_OUT) : 0,
  };
}

/** Where the traveller is: the end of the newest line, or a place reached since that line set off. */
function headOf(stroke: Stroke | undefined, drawn: Point[] | undefined, dots: Dot[]): Point | null {
  const reached = dots.reduce<Dot | null>((newest, dot) => (newest && newest.from > dot.from ? newest : dot), null);
  if (stroke && drawn && (!reached || reached.from <= stroke.to)) return drawn.at(-1) ?? null;
  return reached?.at ?? null;
}

export const rowOpacity = (row: Row, t: number) => clamp((t - row.at) / ROW_IN);

// ---------- The camera ----------

/** Metres to a point of screen at zoom 0 on the equator, as Mapbox counts zoom. */
const METERS_PER_POINT = 78_271.517;

/** The zoom at which `meters` of ground fill `points` of screen. */
export function zoomFor(meters: number, points: number, latitude: number): number {
  return Math.log2((METERS_PER_POINT * Math.cos((latitude * Math.PI) / 180) * points) / Math.max(meters, 1));
}

export function metersPerPoint({ zoom, center }: Camera): number {
  return (METERS_PER_POINT * Math.cos((center[1] * Math.PI) / 180)) / 2 ** zoom;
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
  return { center, zoom, pitch: 0, heading: 0, padding };
}

/**
 * The curve iOS calls "ease in and out", which is how the iPhone's map moves its camera: a cubic
 * Bézier through (0.42, 0) and (0.58, 1). Solved for the moment by halving, which is plenty here.
 */
function eased(share: number): number {
  const along = (u: number, a: number, b: number) => 3 * (1 - u) ** 2 * u * a + 3 * (1 - u) * u ** 2 * b + u ** 3;
  let [low, high] = [0, 1];
  for (let i = 0; i < 24; i++) {
    const middle = (low + high) / 2;
    if (along(middle, 0.42, 0.58) < share) low = middle;
    else high = middle;
  }
  return along((low + high) / 2, 0, 1);
}

/** How far through an eased move it has covered `share` of the way: the curve above, read backwards. */
export function easedMoment(share: number): number {
  let [low, high] = [0, 1];
  for (let i = 0; i < 24; i++) {
    const middle = (low + high) / 2;
    if (eased(middle) < share) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

/** Where the camera is at a moment. The iPhone's map moves by itself; this is for anything that can't. */
export function cameraAt(film: Film, t: number): Camera {
  const index = Math.max(0, film.moves.findLastIndex((move) => move.at <= t));
  const { at, ms, to, curve } = film.moves[index];
  if (index === 0 || curve === 'cut' || t >= at + ms) return to;
  const from = cameraAt(film, at - 1);
  const linear = clamp((t - at) / ms);
  const share = curve === 'ease' ? eased(linear) : linear;
  const mix = (a: number, b: number) => a + (b - a) * share;
  // The short way round.
  const turn = ((to.heading - from.heading + 540) % 360) - 180;
  return {
    center: [mix(from.center[0], to.center[0]), mix(from.center[1], to.center[1])],
    zoom: mix(from.zoom, to.zoom),
    pitch: mix(from.pitch, to.pitch),
    heading: from.heading + turn * share,
    padding: {
      top: mix(from.padding.top, to.padding.top),
      bottom: mix(from.padding.bottom, to.padding.bottom),
      side: mix(from.padding.side, to.padding.side),
    },
  };
}
