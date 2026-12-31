// Sizes, colors and timings of the video, in pixels of the 1080 × 1920 frame. Colors and faces are
// copied from DESIGN.md. It has no imports, because both Node and the browser that draws the video read it.

/** Everything the template needs to draw one short. Files are inside the folder Remotion serves. */
export type VideoProps = { shots: { file: string; frames: number; text: string | null }[]; endCardFrames: number; /** Shown on the first shot, or on the last. */ cityLabel: string | null; isLabelOnLast?: boolean;
  /** Words in the middle that are there at once, and a small wordmark over the end. Missing for shorts from before styles. */ isStyled?: boolean };

export const COMPOSITION = 'quick-clip';
export const FONTS = { text: 'newsreader.ttf', brand: 'newsreader-italic.ttf' };

export const colors = { bg: '#0b0c0e', ink: '#ece6d8' };

/** How dark the black behind words is. Enough for a contrast of 4.5 to 1 (DESIGN.md) even on a white clip. */
export const shade = 0.6;

/**
 * Where words can go. The app fills the screen with the video, so most iPhones cut about 98 off each
 * side. It draws tabs over the top, and the caption, buttons and dock over the bottom, measured from
 * src/components/clip/. The buttons are on the right and start at about 1140, or 930 on an iPhone SE.
 */
export const textArea = { left: 150, right: 860, top: 280, bottom: 1090 };

/** Newsreader for all words: Apple's own typeface can't be put in a video. Its optical size stops at 72. */
export const text = { size: 68, line: 80, weight: 450, opticalSize: 68 };
/**
 * The city, above the words: Subhead in DESIGN.md, at the size a phone shows the video. It is bone
 * like the words, because the grey for second lines is too dark on our shade over a white clip.
 */
export const label = { size: 34, line: 45, weight: 450, opticalSize: 34, gap: 18 };
/** Where the middle of the words is in a short with a style, and how far the shade behind them reaches past them. */
export const middle = { center: 660, left: 150, right: 930, reach: 60, blur: 30 };
/** The small wordmark that ends a short with a style. `bottom` is where its line ends. */
export const smallWordmark = { size: 84, line: 100, weight: 500, opticalSize: 72, bottom: 1080 };
export const wordmark = { size: 190, weight: 500, opticalSize: 72 };

/** The slow fade in DESIGN.md section 6. */
export const fadeSeconds = 0.3;
