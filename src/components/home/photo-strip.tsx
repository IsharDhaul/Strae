import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { photoStrip } from '@/components/home/sizes';
import { colors } from '@/constants/colors';
import { space } from '@/constants/layout';

/** Four squares across, as the mock draws them. Fewer photos keep the same size. */
export function PhotoStrip({ uris, place }: { uris: string[]; place: string }) {
  if (uris.length === 0) return null;
  return (
    <View accessible accessibilityLabel={`Your photos from ${place}`} style={styles.strip}>
      {Array.from({ length: photoStrip.across }, (_, index) => (
        <View key={index} style={styles.cell}>
          {uris[index] !== undefined && (
            <Image source={{ uri: uris[index] }} contentFit="cover" style={styles.photo} />
          )}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: 'row', gap: space.s4, marginTop: space.s12 },
  cell: { flex: 1, aspectRatio: 1 },
  photo: { flex: 1, borderRadius: photoStrip.radius, backgroundColor: colors.s2 },
});
