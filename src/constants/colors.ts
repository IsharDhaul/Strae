// Colour tokens from DESIGN.md section 2. Screens read colours by name from
// `colors`, never as hex values, so a light mode can be added later as a
// second set of values without touching any screen.

const black = {
  /** Every screen */
  bg: '#0b0c0e',
  /** Onboarding, under sheets */
  bg2: '#070809',
  /** Map water, deepest */
  bg3: '#000000',
  /** Grouped lists, cards */
  s1: '#15171a',
  /** Fields, secondary buttons */
  s2: '#1e2125',
  /** Selected segment */
  s3: '#2a2e33',
  /** Text, primary buttons */
  ink: '#ece6d8',
  /** Secondary text */
  ink2: '#bcc3cc',
  /** Labels, hints */
  ink3: '#959fac',
  /** Hairlines: ink at 11% */
  line: 'rgba(236, 230, 216, 0.11)',
  /** Here, on, focus. The one hint colour */
  tide: '#8fb4c8',
  /** Switch on, key action in system alerts. Never text */
  tide2: '#5f8fa9',
  /** Delete and error text */
  red: '#ff6b62',
  /** Behind the white count on a badge */
  badge: '#d7352b',
  /** A liked clip. Never text */
  heart: '#ff453a',
  /** Inset rows on a sheet: black at 26% */
  fill: 'rgba(0, 0, 0, 0.26)',
  /** Glass: dock, round navigation buttons, sheets, alerts, menus, toasts */
  glass: 'rgba(30, 33, 38, 0.74)',
  /** Glass, the raised kind */
  glassRaised: 'rgba(40, 44, 50, 0.82)',
  /** The dock over a clip, darker so it never fights the picture */
  glassOverClip: 'rgba(16, 18, 21, 0.74)',
  /** The half-point light edge on glass: ink at 20% */
  glassEdge: 'rgba(236, 230, 216, 0.2)',
  /** Behind the selected tab: ink at 12% */
  plate: 'rgba(236, 230, 216, 0.12)',
  /** The handle on top of a sheet: ink at 34% */
  grabber: 'rgba(236, 230, 216, 0.34)',
  /** Dims the screen under a sheet */
  scrim: 'rgba(0, 0, 0, 0.42)',
  /** The one shadow, under glass */
  shadow: 'rgba(0, 0, 0, 0.34)',
  /** Icons and the plus button over a clip, and the count on a badge */
  white: '#ffffff',
} as const;

export type ColorName = keyof typeof black;
export type ColorScheme = Record<ColorName, string>;

/** Phase 1 is dark only. A light scheme is added here once it is redesigned. */
export const schemes = { black } satisfies Record<string, ColorScheme>;

export const colors: ColorScheme = schemes.black;
