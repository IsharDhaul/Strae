import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { colors } from '@/constants/colors';

import { horizon } from './sizes';

type GlobePlaceProps = {
  /** `full` on Welcome, where the globe fills the lower part. `horizon` on every typed step */
  at: 'full' | 'horizon';
};

/**
 * Where the globe goes once S1 has built it (`src/components/globe/`). Empty and dark until then. It
 * is behind everything else and nothing on the screen depends on it, so the globe can fill it as is.
 */
export function GlobePlace({ at }: GlobePlaceProps) {
  const { height } = useWindowDimensions();
  return <View style={[styles.place, at === 'full' ? styles.full : { height: height * horizon.height }]} />;
}

const styles = StyleSheet.create({
  place: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    overflow: 'hidden',
    pointerEvents: 'none',
    backgroundColor: colors.bg2,
  },
  full: {
    bottom: 0,
  },
});
