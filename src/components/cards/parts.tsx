// What the story cards are drawn with: the three faces, the wordmark, photos, the barcode and the
// dashed rule. Nothing here follows the phone's text size, because a card is a picture.

import { Image } from 'expo-image';
import { StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Svg, { Line, Rect } from 'react-native-svg';

import { colors } from '@/constants/colors';
import { brandTextStyle, textStyles } from '@/constants/fonts';

import type { Picture } from './data';
import { barsAcross } from './route';
import { backdropBlur, ink } from './sizes';

type WordsProps = {
  size: number;
  color?: string;
  /** Extra space between letters, for small capitals */
  spaced?: number;
  lines?: number;
  style?: StyleProp<TextStyle>;
  children: string;
};

/** B612 Mono: every piece of data. */
export function Mono({ size, color = ink.print, spaced = 0, lines = 1, style, children }: WordsProps) {
  return (
    <Text
      allowFontScaling={false}
      numberOfLines={lines}
      style={[{ fontFamily: textStyles.data.fontFamily, fontSize: size, lineHeight: Math.round(size * 1.35), letterSpacing: spaced, color }, style]}>
      {children}
    </Text>
  );
}

/** Newsreader: titles, place names and large numbers. */
export function Serif({ size, color = colors.ink, lines = 1, style, children }: Omit<WordsProps, 'spaced'>) {
  return (
    <Text
      allowFontScaling={false}
      numberOfLines={lines}
      style={[{ ...textStyles.largeTitle, fontSize: size, lineHeight: Math.round(size * 1.14), color }, style]}>
      {children}
    </Text>
  );
}

/** The system face, for the few second lines that are neither. */
export function Plain({ size, color = colors.ink2, lines = 1, style, children }: Omit<WordsProps, 'spaced'>) {
  return (
    <Text allowFontScaling={false} numberOfLines={lines} style={[{ fontSize: size, lineHeight: Math.round(size * 1.3), color }, style]}>
      {children}
    </Text>
  );
}

/** The stræ wordmark, small, on every card. */
export function Mark({ size, color = colors.ink }: { size: number; color?: string }) {
  return (
    <Text allowFontScaling={false} accessibilityLabel="Strae" style={[brandTextStyle(size), { lineHeight: Math.round(size * 1.2), color }]}>
      stræ
    </Text>
  );
}

/** Fills whatever it is in. `blur` is for the photo behind a paper card. */
export function Photo({ picture, blur = 0, style }: { picture: Picture | null; blur?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.photo, style]}>
      {picture !== null && (
        <Image
          source={typeof picture === 'string' ? { uri: picture } : picture}
          contentFit="cover"
          blurRadius={blur}
          // A card is made of the person's own photos, which must not be kept a second time.
          cachePolicy="memory"
          style={StyleSheet.absoluteFill}
        />
      )}
    </View>
  );
}

/** A blurred photo from the trip with the light taken down, or plain black without one (6.8 to 6.11). */
export function Backdrop({ picture }: { picture: Picture | null }) {
  return (
    <View style={[StyleSheet.absoluteFill, styles.backdrop]}>
      {/* Larger than the card, so the blur has no pale edge. */}
      <Photo picture={picture} blur={backdropBlur} style={styles.bleed} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: ink.dim }]} />
    </View>
  );
}

/** A Code 39 barcode of `text`: scan it and that is all it says. */
export function Barcode({ text, width, height, color = ink.print }: { text: string; width: number; height: number; color?: string }) {
  const bars = barsAcross(text, width);
  return (
    <Svg width={width} height={height} accessibilityLabel={`Barcode: ${text}`}>
      {bars.map((bar) => (
        <Rect key={bar.x} x={bar.x} y={0} width={bar.width} height={height} fill={color} />
      ))}
    </Svg>
  );
}

export function DashedRule({ width, color = ink.rule, dash = 3 }: { width: number; color?: string; dash?: number }) {
  return (
    <Svg width={width} height={1}>
      <Line x1={0} y1={0.5} x2={width} y2={0.5} stroke={color} strokeWidth={1} strokeDasharray={`${dash} ${dash}`} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  photo: {
    overflow: 'hidden',
    backgroundColor: colors.s2,
  },
  backdrop: {
    overflow: 'hidden',
    backgroundColor: colors.bg,
  },
  bleed: {
    position: 'absolute',
    top: -40,
    left: -40,
    right: -40,
    bottom: -40,
    backgroundColor: colors.bg,
  },
});
