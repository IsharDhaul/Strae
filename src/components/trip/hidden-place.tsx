import { Moon } from 'phosphor-react-native/src/icons/Moon';
import { StyleSheet, View } from 'react-native';

import { colors } from '@/constants/colors';
import { size as sizes } from '@/constants/layout';

/** The moon where the photo of an 18+ place would be (11.10 to 11.13). */
export function MoonTile({ size, radius }: { size: number; radius: number }) {
  return (
    <View style={[styles.tile, { width: size, height: size, borderRadius: radius }]}>
      <Moon size={sizes.iconSmall} color={colors.ink2} />
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.s3,
  },
});
