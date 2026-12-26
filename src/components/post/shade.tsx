import { StyleSheet, View } from 'react-native';

import { colors } from '@/constants/colors';
import { size } from '@/constants/layout';

/** Darkens the bottom of a photograph, so white text on it can be read. */
export function Shade() {
  return <View style={styles.shade} />;
}

const styles = StyleSheet.create({
  shade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: size.touch,
    experimental_backgroundImage: `linear-gradient(to bottom, transparent, ${colors.scrim})`,
  },
});
