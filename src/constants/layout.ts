// Space, shape and surface tokens from DESIGN.md section 4. Sizes of single
// parts that DESIGN.md does not list were measured from the mock.

import { colors } from '@/constants/colors';

/** The 4 pt grid. Use these, not raw numbers. */
export const space = {
  s4: 4,
  s8: 8,
  s12: 12,
  s16: 16,
  s20: 20,
  s24: 24,
  s32: 32,
  s40: 40,
  s56: 56,
} as const;

export const screenMargin = space.s20;
/** Glass buttons at the top corners sit a little further out than the content */
export const navMargin = space.s16;

export const radius = {
  thumbnail: 10,
  /** Fields and tiles */
  field: 16,
  /** Cards and groups */
  card: 22,
  heroPhoto: 28,
  floatingSheet: 47,
  screen: 55,
  /** Buttons and the dock */
  capsule: 999,
} as const;

export const size = {
  /** Rows are at least this tall */
  row: 60,
  /** Rows inside a group */
  groupedRow: 52,
  /** Every touch area is at least this big, even where the drawing is smaller */
  touch: 44,
  hairline: 0.5,
  dockIcon: 24,
  icon: 22,
  iconSmall: 20,
  chevron: 16,
  /** Round glass navigation buttons */
  navButton: 44,
  /** The profile button with initials */
  profileButton: 36,
  /** Sheets float this far inside the screen */
  sheetInset: 8,
  button: { large: 50, medium: 36, small: 30 },
  buttonPadding: { large: space.s24, medium: space.s16, small: space.s12 },
  /** Between stacked buttons or cards */
  stackGap: 10,
  /** Leading picture on a row */
  thumbnail: 56,
  avatar: 36,
} as const;

/** Glass is allowed only on the dock, round navigation buttons, sheets, alerts, menus and toasts. */
export const glass = {
  blur: 26,
  saturation: 1.7,
  /** The half-point light edge */
  edgeWidth: 0.5,
  /** expo-blur takes a strength from 1 to 100, not a radius. This is the closest match to blur 26 */
  blurIntensity: 60,
} as const;

export const dock = {
  height: 64,
  /** From the left and right screen edges */
  inset: 18,
  /** From the bottom screen edge */
  bottom: 23,
  /** On wide windows it stops growing */
  maxWidth: 420,
  paddingX: 8,
  paddingY: 6,
  gap: 4,
  plus: 46,
  plusIcon: 22,
  iconLabelGap: 3,
  badge: 17,
  badgeOffset: { top: -3, right: -11 },
} as const;

export const sheet = {
  grabber: { width: 36, height: 5, top: 7 },
  /** Space above the title, where the grabber sits */
  paddingTop: 32,
  paddingX: 20,
  /** The title and close button sit slightly further in than the content */
  titleInset: 4,
  paddingBottom: 26,
  close: 32,
  closeIcon: 16,
  /** Dragged down past this share of its height, a sheet closes */
  dismissShare: 1 / 3,
  /** Thrown down faster than this, in points a second, it closes too */
  dismissVelocity: 800,
  /** Dragged up past its height, it moves this share of the finger */
  rubberBand: 0.15,
} as const;

/** The two cards on the Plus sheet and their small previews. */
export const plusCard = {
  padding: 14,
  previewWidth: 68,
  previewHeight: 92,
  chevron: 18,
  pass: { width: 47, height: 60, radius: 3, padding: 6, tilt: '-4deg', tear: 1, barcodeHeight: 12 },
} as const;

/** The one shadow, under anything that floats: 0 10 30, 34% black. */
export const floatShadow = {
  boxShadow: `0px 10px 30px ${colors.shadow}`,
} as const;

/** Button feedback from DESIGN.md section 7. */
export const pressed = { scale: 0.97, opacity: 0.85 } as const;
export const disabledOpacity = 0.38;
