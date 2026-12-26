// Turns the faces named in type.ts into font files and text styles.
// Newsreader is a variable font: one file holds every weight and optical size
// (the letter shapes change subtly with size). iOS only picks named weights by
// itself, so 450 and the optical size are set directly on each style.

import type { TextStyle } from 'react-native';

import { brandMark, type, type TypeName, type TypeStyle } from '@/constants/type';

export const fontFiles = {
  Newsreader: require('@/assets/fonts/newsreader.ttf'),
  'Newsreader-Italic': require('@/assets/fonts/newsreader-italic.ttf'),
  'B612Mono-Regular': require('@/assets/fonts/b612-mono.ttf'),
};

type FontFamily = keyof typeof fontFiles;

const newsreaderFamily: FontFamily = 'Newsreader';
const newsreaderItalicFamily: FontFamily = 'Newsreader-Italic';
const monoFamily: FontFamily = 'B612Mono-Regular';

/** Newsreader's own optical size range. */
const opticalSize = { min: 6, max: 72 };

function newsreaderAxes(size: number, weight: number) {
  const opsz = Math.min(Math.max(size, opticalSize.min), opticalSize.max);
  return `'opsz' ${opsz}, 'wght' ${weight}`;
}

function toTextStyle({ face, weight, size, lineHeight }: TypeStyle): TextStyle {
  const base: TextStyle = { fontSize: size, lineHeight };
  switch (face) {
    case 'newsreader':
      return {
        ...base,
        fontFamily: newsreaderFamily,
        fontVariationSettings: newsreaderAxes(size, weight),
      };
    case 'mono':
      return { ...base, fontFamily: monoFamily };
    case 'system':
      // No family means the platform's own typeface, SF Pro on iPhone.
      return { ...base, fontWeight: weight };
  }
}

/** Every style in DESIGN.md section 3, ready to put on a Text. */
export const textStyles = Object.fromEntries(
  Object.entries(type).map(([name, style]) => [name, toTextStyle(style)]),
) as Record<TypeName, TextStyle>;

/** The mark and wordmark only, at whatever size they are drawn. */
export function brandTextStyle(size: number): TextStyle {
  return {
    fontFamily: newsreaderItalicFamily,
    fontSize: size,
    fontVariationSettings: newsreaderAxes(size, brandMark.weight),
  };
}
