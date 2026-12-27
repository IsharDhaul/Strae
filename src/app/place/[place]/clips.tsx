import { useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ClipFeed } from '@/components/clip/clip-feed';
import { Toast, useToast } from '@/components/clip/toast';
import { feedOf, kindOfId } from '@/components/place/subject';
import { EmptyState } from '@/components/ui/states';
import { BackButton, TopBar } from '@/components/ui/top-bar';
import { colors } from '@/constants/colors';

/** The clips from one city, country or place, full screen. Back returns to where it was opened. */
export default function PlaceClipsScreen() {
  const { place, clip } = useLocalSearchParams<{ place: string; clip?: string }>();
  const { bottom } = useSafeAreaInsets();
  const { toast, showToast } = useToast();
  const source = useMemo(() => {
    const kind = kindOfId(place);
    return kind && feedOf(kind, place);
  }, [place]);

  return (
    <View style={styles.screen}>
      {source ? (
        <ClipFeed source={source} startClipId={clip} bottomSpace={bottom} showToast={showToast} />
      ) : (
        <EmptyState title="This place isn’t here" message="The link may be wrong." />
      )}
      <View style={styles.bar}>
        <TopBar left={<BackButton />} />
      </View>
      <Toast toast={toast} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  bar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    pointerEvents: 'box-none',
  },
});
