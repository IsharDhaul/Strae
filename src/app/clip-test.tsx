import { Redirect, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { ClipActions } from '@/components/clip/clip-page';
import { clipLayout } from '@/components/clip/clip-layout';
import { ClipSheet } from '@/components/clip/clip-sheet';
import { ClipTile } from '@/components/clip/clip-tile';
import { ClipVideo } from '@/components/clip/clip-video';
import { ClipWords } from '@/components/clip/clip-words';
import { Shade } from '@/components/clip/shade';
import { StraeCredits } from '@/components/clip/strae-badge';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { screenMargin, size } from '@/constants/layout';
import { readClips } from '@/lib/clips';
import { DataError, type Clip } from '@/lib/shapes';

const ignore = () => {};

// Temporary, for C3: plays one real, live clip in the player Reels uses, with its picture as a tile in
// the corner and its words underneath. The badge opens the credits; Add to trip and Follow do nothing here,
// because they belong to the feed. Delete it when C6 is done, because Reels shows real clips then. In development builds
// only, and signed in. Nothing in the app links here. Open strae://clip-test?id=<clip ID> from Safari.
export default function ClipTestScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { top, bottom } = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const progress = useSharedValue(0);
  const [clip, setClip] = useState<Clip | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [captionOpen, setCaptionOpen] = useState(false);
  const [sheet, setSheet] = useState<'closed' | 'open' | 'closing'>('closed');
  const actions: ClipActions = {
    onLike: ignore,
    onPlaces: ignore,
    onShare: ignore,
    onMore: ignore,
    onAddToTrip: ignore,
    onFollow: ignore,
    onCredits: () => setSheet('open'),
    onWatched: ignore,
  };

  useEffect(() => {
    if (!id) return;
    let isCurrent = true;
    readClips([id]).then(
      ([found]) => {
        if (!isCurrent) return;
        setClip(found ?? null);
        setProblem(found ? null : 'There is no live clip with that ID that you may see.');
      },
      (error: unknown) => isCurrent && setProblem(`It failed: ${error instanceof DataError ? error.reason : 'unknown'}.`),
    );
    return () => {
      isCurrent = false;
    };
  }, [id]);

  if (!__DEV__) return <Redirect href="/" />;

  const words = id ? problem : 'Add ?id= and a clip’s ID to the link.';
  return (
    <View style={styles.screen}>
      {clip && <ClipVideo key={clip.id} clip={clip} isNear isCurrent isPaused={false} progress={progress} onWatched={ignore} />}
      {clip && <Shade edge="bottom" height={height / 2} strength={0.75} />}
      <View style={[styles.corner, { top }]}>
        {clip && <ClipTile clip={clip} width={size.thumbnail * 2} onPress={ignore} />}
        {words && <Text type="subhead">{words}</Text>}
      </View>
      {clip && (
        <View style={[styles.words, { bottom: bottom + screenMargin }]}>
          <ClipWords clip={clip} actions={actions} isOpen={captionOpen} onToggle={() => setCaptionOpen(!captionOpen)} />
        </View>
      )}
      {clip?.author.kind === 'strae' && sheet !== 'closed' && (
        <ClipSheet
          visible={sheet === 'open'}
          title="From Strae"
          closeButton
          onClose={() => setSheet('closing')}
          onClosed={() => setSheet('closed')}>
          <StraeCredits credits={clip.author.credits} />
        </ClipSheet>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  corner: {
    position: 'absolute',
    left: screenMargin,
    right: screenMargin,
    alignItems: 'flex-start',
  },
  words: {
    position: 'absolute',
    left: clipLayout.margin,
    right: clipLayout.margin,
  },
});
