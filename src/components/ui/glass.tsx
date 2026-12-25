import { BlurView } from 'expo-blur';
import { StyleSheet, View, type ViewProps } from 'react-native';

import { colors, type ColorName } from '@/constants/colors';
import { floatShadow, glass, radius as radii } from '@/constants/layout';

export type GlassProps = ViewProps & {
  /** `raised` for sheets and menus, `overClip` for the dock on Reels */
  kind?: 'regular' | 'raised' | 'overClip';
  radius?: number;
};

const fills: Record<NonNullable<GlassProps['kind']>, ColorName> = {
  regular: 'glass',
  raised: 'glassRaised',
  overClip: 'glassOverClip',
};

/**
 * Frosted glass with the one shadow and the light edge. Only for the dock,
 * round navigation buttons, sheets, alerts, menus and toasts.
 */
export function Glass({
  kind = 'regular',
  radius = radii.capsule,
  style,
  children,
  ...rest
}: GlassProps) {
  return (
    <View style={[floatShadow, { borderRadius: radius }, style]} {...rest}>
      <View style={[styles.surface, { borderRadius: radius }]}>
        <BlurView
          intensity={glass.blurIntensity}
          tint="systemUltraThinMaterialDark"
          style={StyleSheet.absoluteFill}
        />
        <View style={[styles.fill, { borderRadius: radius, backgroundColor: colors[fills[kind]] }]} />
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  surface: {
    ...StyleSheet.absoluteFill,
    overflow: 'hidden',
    pointerEvents: 'none',
  },
  fill: {
    ...StyleSheet.absoluteFill,
    borderWidth: glass.edgeWidth,
    borderColor: colors.glassEdge,
  },
});
