import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { space } from '@/constants/layout';

/** Says why there is no map, high enough that the sheet at half height doesn't cover it. */
export function MapNote({ children }: { children: ReactNode }) {
  return (
    <View style={styles.note}>
      <Text type="subhead" color="ink2" style={styles.words}>
        {children}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  note: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    paddingTop: '45%',
    paddingHorizontal: space.s40,
    backgroundColor: colors.bg,
  },
  words: {
    textAlign: 'center',
  },
});
