import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useId } from 'react';

import { colors } from '@/constants/colors';

type ShadeProps = {
  edge: 'top' | 'bottom';
  height: number;
  /** How dark it gets at the edge, from 0 to 1 */
  strength: number;
};

/** Darkens the picture behind words, so they stay readable on any clip. */
export function Shade({ edge, height, strength }: ShadeProps) {
  const id = useId();
  const [from, to] = edge === 'top' ? [strength, 0] : [0, strength];
  return (
    <View style={[styles.shade, { height, [edge]: 0 }]}>
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={colors.bg3} stopOpacity={from} />
            <Stop offset="0.5" stopColor={colors.bg3} stopOpacity={edge === 'top' ? strength * 0.4 : strength * 0.7} />
            <Stop offset="1" stopColor={colors.bg3} stopOpacity={to} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  shade: {
    position: 'absolute',
    left: 0,
    right: 0,
    pointerEvents: 'none',
  },
});
