import { Image } from 'expo-image';
import { Play } from 'phosphor-react-native/src/icons/Play';
import { StyleSheet, View } from 'react-native';

import { creatorLayout } from '@/components/clip/clip-layout';
import { videoFor } from '@/components/clip/sample-videos';
import { Shade } from '@/components/clip/shade';
import { formatCount } from '@/components/clip/words';
import { PressScale } from '@/components/ui/press-scale';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { size, space } from '@/constants/layout';
import type { Clip } from '@/lib/shapes';

/** The still that stands for a clip in a grid or a row. */
export function ClipStill({ clip }: { clip: Clip }) {
  return (
    <Image
      source={clip.poster ? { uri: clip.poster.url, cacheKey: clip.id } : videoFor(clip.videoId)?.still}
      // Pictures of clips are private, and the default would save them on the phone.
      cachePolicy="memory"
      contentFit="cover"
      style={StyleSheet.absoluteFill}
    />
  );
}

/** One clip in a grid, on a creator's page or a place's. */
export function ClipTile({ clip, width, onPress }: { clip: Clip; width: number; onPress: () => void }) {
  return (
    <PressScale
      accessibilityLabel={`${clip.caption}, ${clip.viewCount} views`}
      onPress={onPress}
      style={[styles.tile, { width, height: width * creatorLayout.gridRatio }]}>
      <ClipStill clip={clip} />
      <Shade edge="bottom" height={space.s56} strength={0.6} />
      <View style={styles.views}>
        <Play size={10} color={colors.white} weight="fill" />
        <Text type="caption" color="white" style={styles.viewCount}>
          {formatCount(clip.viewCount)}
        </Text>
      </View>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  tile: {
    overflow: 'hidden',
    backgroundColor: colors.s1,
  },
  views: {
    position: 'absolute',
    left: size.stackGap,
    bottom: space.s8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s4,
  },
  viewCount: {
    fontWeight: '600',
  },
});
