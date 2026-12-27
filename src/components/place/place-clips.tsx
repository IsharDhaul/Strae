import { router } from 'expo-router';
import { useCallback } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { creatorLayout } from '@/components/clip/clip-layout';
import { ClipTile } from '@/components/clip/clip-tile';
import { useLoaded } from '@/components/clip/use-loaded';
import { failureWords } from '@/components/clip/words';
import { feedOf, idOf } from '@/components/place/subject';
import { clipsShown, sectionTop } from '@/components/search/sizes';
import { PressScale } from '@/components/ui/press-scale';
import { FailedState } from '@/components/ui/states';
import { Text } from '@/components/ui/text';
import { screenMargin, space } from '@/constants/layout';
import { getFeed } from '@/lib/data/feed';
import type { PageSubject } from '@/lib/shapes';

/** "Clips from here". With none it is left out: "On Strae" above already says so. */
export function PlaceClips({ what }: { what: PageSubject }) {
  const { width } = useWindowDimensions();
  const { kind } = what;
  const place = idOf(what);
  const load = useCallback(() => getFeed(feedOf(kind, place)), [kind, place]);
  const { data, error, retry } = useLoaded(load);

  const open = (clip?: string) => router.push({ pathname: '/place/[place]/clips', params: { place, clip } });

  if (error) {
    return (
      <View style={styles.failed}>
        <FailedState
          title="Clips didn’t load"
          message={failureWords(error, 'watch clips.', 'The rest of this page is up to date.')}
          onRetry={retry}
        />
      </View>
    );
  }
  if (!data || data.items.length === 0) return null;

  const { gridColumns, gridGap } = creatorLayout;
  const tileWidth = (width - gridGap * (gridColumns - 1)) / gridColumns;
  return (
    <View>
      <View style={styles.header}>
        <Text type="title2" accessibilityRole="header">
          Clips from here
        </Text>
        <PressScale accessibilityLabel="See all clips from here" hitSlop={space.s12} onPress={() => open()}>
          <Text type="subhead" color="ink2">
            See all
          </Text>
        </PressScale>
      </View>
      <View style={styles.grid}>
        {data.items.slice(0, clipsShown).map((clip) => (
          <ClipTile key={clip.id} clip={clip} width={tileWidth} onPress={() => open(clip.id)} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  failed: {
    marginTop: sectionTop,
    paddingHorizontal: screenMargin,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingTop: sectionTop,
    paddingBottom: space.s8,
    paddingHorizontal: screenMargin,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: creatorLayout.gridGap,
    marginTop: creatorLayout.gridGap * 3,
  },
});
