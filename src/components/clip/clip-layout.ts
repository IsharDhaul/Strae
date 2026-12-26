// Sizes used only over a clip and on its sheets, measured from the mock (5.1 to 5.10).

export const clipLayout = {
  /** From the left and right screen edges */
  margin: 14,
  /** Right edge of the action icons */
  railRight: 18,
  railIcon: 28,
  railWidth: 48,
  /** Space kept free beside the words for the actions */
  railSpace: 72,
  avatar: 30,
  addHeight: 34,
  followHeight: 26,
  followRadius: 8,
  locationIcon: 12,
  progress: 2,
  /** Between the progress line and the dock, or the bottom of the screen */
  aboveDock: 15,
  topShade: 180,
  tabUnderline: { width: 22, height: 2 },
  /** The heart that lands where someone double taps */
  heart: 104,
  toastHeight: 44,
  /** A toast drops in from this far above */
  toastDrop: 12,
  /** Lines of a caption before "more" */
  captionLines: 3,
} as const;

export const clipSheet = {
  paddingX: 24,
  paddingTop: 30,
  /** A menu starts higher, because it has no title, and its groups sit wider */
  menuPaddingTop: 32,
  menuPaddingX: 16,
  rowPadding: 10.5,
  rowGap: 14,
  plainRow: 50,
  avatar: 28,
  avatarOverlap: 11,
} as const;

export const creatorLayout = {
  avatar: 64,
  statGap: 36,
  shareWidth: 48,
  gridGap: 3,
  gridColumns: 3,
  /** Height over width of one clip in the grid */
  gridRatio: 168 / 129,
} as const;

/** How long a toast stays, in seconds. */
export const toastSeconds = 3;
