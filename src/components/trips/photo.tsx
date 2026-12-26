import { Image } from 'expo-image';
import { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { shadeOpacity } from '@/components/trips/sizes';
import { colors, type ColorName } from '@/constants/colors';
import { radius as radii, size as sizes } from '@/constants/layout';
import { timings } from '@/constants/motion';
import type { Photo } from '@/lib/shapes';

type ThumbnailProps = { photo: Photo | null; size?: number; radius?: number };

/** The picture on a row. A plain tile when the city has no photograph yet. */
export function Thumbnail({ photo, size = sizes.thumbnail, radius = radii.thumbnail }: ThumbnailProps) {
  return (
    <View style={[styles.frame, { width: size, height: size, borderRadius: radius }]}>
      <PhotoFill photo={photo} />
    </View>
  );
}

/** Fills whatever it is in. Put it first, under the words. */
export function PhotoFill({ photo }: { photo: Photo | null }) {
  if (!photo) return null;
  return (
    <Image source={photo.url} contentFit="cover" transition={timings.fade * 1000} style={StyleSheet.absoluteFill} />
  );
}

type ShadeProps = {
  /** Dark at the foot, for words on a photograph, or at the top, behind the buttons */
  from: 'top' | 'bottom';
  color: ColorName;
  opacity?: number;
};

/** The only thing allowed over a photograph (DESIGN.md section 5). */
export function Shade({ from, color, opacity = shadeOpacity }: ShadeProps) {
  // Two shades on one page would otherwise share a name in a browser.
  const id = `shade${useId().replace(/\W/g, '')}`;
  const [start, end] = from === 'top' ? [opacity, 0] : [0, opacity];
  return (
    <View style={styles.shade}>
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <Stop offset={from === 'top' ? '0.6' : '0.35'} stopColor={colors[color]} stopOpacity={start} />
            <Stop offset="1" stopColor={colors[color]} stopOpacity={end} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    overflow: 'hidden',
    backgroundColor: colors.s2,
  },
  shade: {
    ...StyleSheet.absoluteFill,
    pointerEvents: 'none',
  },
});
