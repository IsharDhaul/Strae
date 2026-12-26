import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { colors } from '@/constants/colors';
import { radius, size } from '@/constants/layout';
import type { Photo } from '@/lib/shapes';

/** The square picture that starts a row. Without a photo it is a plain tile. */
export function Thumbnail({ photo, children }: { photo?: Photo | null; children?: ReactNode }) {
  return (
    <View style={styles.tile}>
      {photo && <Image source={photo.url} contentFit="cover" style={StyleSheet.absoluteFill} />}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    width: size.thumbnail,
    height: size.thumbnail,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderRadius: radius.thumbnail,
    backgroundColor: colors.fill,
  },
});
