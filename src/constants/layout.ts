// Space, shape and surface tokens from DESIGN.md section 4.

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
  /** Round glass navigation buttons */
  navButton: 44,
  /** The profile button with initials */
  profileButton: 36,
  /** Sheets float this far inside the screen */
  sheetInset: 8,
  button: { large: 50, medium: 36, small: 30 },
} as const;

/** Glass is allowed only on the dock, round navigation buttons, sheets, alerts, menus and toasts. */
export const glass = {
  blur: 26,
  saturation: 1.7,
  /** The half-point light edge */
  edgeWidth: 0.5,
} as const;

/** The one shadow, under anything that floats: 0 10 30, 34% black. */
export const floatShadow = {
  shadowColor: '#000000',
  shadowOffset: { width: 0, height: 10 },
  shadowRadius: 30,
  shadowOpacity: 0.34,
} as const;

/** Button feedback from DESIGN.md section 7. */
export const pressed = { scale: 0.97, opacity: 0.85 } as const;
export const disabledOpacity = 0.38;
