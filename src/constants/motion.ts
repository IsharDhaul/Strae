// Motion tokens from DESIGN.md section 6. Springs are written the way Apple
// writes them, as a duration and a bounce, and turned into the stiffness and
// damping that animation libraries ask for.

type SpringSpec = { duration: number; bounce: number };

export type Spring = SpringSpec & { stiffness: number; damping: number; mass: 1 };

function spring({ duration, bounce }: SpringSpec): Spring {
  return {
    duration,
    bounce,
    stiffness: ((2 * Math.PI) / duration) ** 2,
    damping: ((1 - bounce) * 4 * Math.PI) / duration,
    mass: 1,
  };
}

export const springs = {
  /** Taps, toggles, the dock plate */
  snappy: spring({ duration: 0.3, bounce: 0 }),
  /** Pushes, a card growing into a page, toasts */
  smooth: spring({ duration: 0.45, bounce: 0 }),
  /** Sheets settling at a height */
  sheet: spring({ duration: 0.5, bounce: 0.12 }),
  /** A like, a tick, a vote landing. The only bounce */
  lively: spring({ duration: 0.4, bounce: 0.25 }),
  /** The globe turning to a place, map zooms */
  globe: spring({ duration: 0.9, bounce: 0 }),
  /** First launch only */
  rise: spring({ duration: 1.4, bounce: 0 }),
} as const;

/** Not springs. Durations are in seconds. */
export const timings = {
  /** Linear */
  fade: 0.15,
  /** Ease out */
  slowFade: 0.3,
  /** Counts rolling up, ease out */
  countRoll: 0.4,
  /** Routes are drawn at constant speed, within this range */
  routeMin: 0.7,
  routeMax: 2.4,
  /** One tab's screen giving way to another's */
  tabFade: 0.2,
  /** With Reduce Motion, reveals and zooms become cross-fades this long */
  reducedMotionFade: 0.2,
  /** Loading shapes show only after this long */
  loadingDelay: 0.3,
} as const;

/** The globe coasts after the finger lifts, losing this much speed each frame. */
export const globeFriction = 0.955;

/** The part of a spring that Reanimated takes. */
export function springConfig({ stiffness, damping, mass }: Spring) {
  'worklet';
  return { stiffness, damping, mass };
}
