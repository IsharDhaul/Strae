import { useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ClipFeed } from '@/components/clip/clip-feed';
import { Toast, useToast } from '@/components/clip/toast';
import { BackButton, TopBar } from '@/components/ui/top-bar';
import { colors } from '@/constants/colors';
import type { FeedSource } from '@/lib/shapes';

/** One creator's clips, full screen, opened from their page. */
export default function CreatorClipsScreen() {
  const { creator, clip } = useLocalSearchParams<{ creator: string; clip?: string }>();
  const { bottom } = useSafeAreaInsets();
  const { toast, showToast } = useToast();
  const source = useMemo((): FeedSource => ({ kind: 'creator', personId: creator }), [creator]);

  return (
    <View style={styles.screen}>
      <ClipFeed source={source} startClipId={clip} bottomSpace={bottom} showToast={showToast} />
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
