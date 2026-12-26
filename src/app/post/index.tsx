import { Image } from 'expo-image';
import { impactAsync, ImpactFeedbackStyle } from 'expo-haptics';
import { addListener, presentPermissionsPicker } from 'expo-media-library';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Linking, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useDrafts } from '@/components/post/drafts';
import { askForLibrary, openSystemPicker, readLibrary, type LibraryAccess, type LibraryVideo } from '@/components/post/library';
import { PostHeader } from '@/components/post/post-header';
import { Shade } from '@/components/post/shade';
import { clipRules, pickGrid } from '@/components/post/sizes';
import { Tick } from '@/components/post/tick';
import { clock, dimmedNote, lengthProblem } from '@/components/post/words';
import { Button } from '@/components/ui/button';
import { NavButton } from '@/components/ui/nav-button';
import { PressScale } from '@/components/ui/press-scale';
import { EmptyState, FailedState, LoadingShape, LoadingState } from '@/components/ui/states';
import { Text } from '@/components/ui/text';
import { screenMargin, space } from '@/constants/layout';

type Library =
  | { kind: 'loading' }
  | { kind: 'failed' }
  | { kind: 'ready'; access: LibraryAccess; videos: LibraryVideo[]; hasMore: boolean };

async function openLibrary(): Promise<Library> {
  try {
    const access = await askForLibrary();
    const videos = access === 'refused' ? [] : await readLibrary(0);
    return { kind: 'ready', access, videos, hasMore: videos.length === pickGrid.page };
  } catch (error) {
    console.warn('The photo library did not open', error);
    return { kind: 'failed' };
  }
}

/** Mock 6.3: the videos on this phone, numbered in the order they are picked. */
export default function PickScreen() {
  const { bottom } = useSafeAreaInsets();
  const { drafts, toggle } = useDrafts();
  const [library, setLibrary] = useState<Library>({ kind: 'loading' });
  const [opening, setOpening] = useState(false);

  useEffect(() => {
    const load = () => void openLibrary().then(setLibrary);
    load();
    // A video filmed or shared with Strae while this is open shows up too.
    const changes = addListener(load);
    return () => changes.remove();
  }, []);

  const loadMore = async () => {
    if (library.kind !== 'ready' || !library.hasMore) return;
    const more = await readLibrary(library.videos.length).catch(() => []);
    setLibrary((old) => {
      if (old.kind !== 'ready') return old;
      const known = new Set(old.videos.map(({ id }) => id));
      const fresh = more.filter(({ id }) => !known.has(id));
      return { ...old, videos: [...old.videos, ...fresh], hasMore: more.length === pickGrid.page };
    });
  };

  const chooseFromPicker = async () => {
    setOpening(true);
    try {
      const chosen = await openSystemPicker();
      setLibrary((old) => (old.kind === 'ready' ? { ...old, videos: [...chosen, ...old.videos] } : old));
      // They were already picked once, so the ones that fit arrive numbered.
      chosen.filter(({ seconds }) => lengthProblem(seconds) === null).forEach(toggle);
    } catch (error) {
      console.warn('The system picker failed', error);
      setLibrary({ kind: 'failed' });
    }
    setOpening(false);
  };

  const pick = (video: LibraryVideo) => {
    if (Platform.OS !== 'web') void impactAsync(ImpactFeedbackStyle.Light);
    toggle(video);
  };

  const videos = library.kind === 'ready' ? library.videos : [];
  const note = dimmedNote(videos.map(({ seconds }) => seconds));
  const full = drafts.length === clipRules.maxClips;

  return (
    <View style={styles.screen}>
      <PostHeader
        left={<NavButton text="Cancel" onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))} />}
        title="Recents"
        subtitle={`${drafts.length} of ${clipRules.maxClips}`}
        action={{
          label: 'Next',
          disabled: drafts.length === 0,
          onPress: () => router.push({ pathname: '/post/trim', params: { clip: 0 } }),
        }}
      />

      {library.kind === 'loading' && (
        <LoadingState>
          <View style={styles.loading}>
            {Array.from({ length: 15 }, (_, index) => (
              <View key={index} style={styles.loadingTile}>
                <LoadingShape width="100%" height={128} radius={0} />
              </View>
            ))}
          </View>
        </LoadingState>
      )}

      {library.kind === 'failed' && (
        <View style={styles.failed}>
          <FailedState
            title="Your videos didn’t load"
            message="Strae could not read them just now. They are all still in Photos."
            onRetry={() => {
              setLibrary({ kind: 'loading' });
              void openLibrary().then(setLibrary);
            }}
          />
        </View>
      )}

      {library.kind === 'ready' &&
        videos.length === 0 &&
        (library.access === 'refused' ? (
          <EmptyState
            title="Choose your videos"
            message="Strae can’t see your library, so pick the ones to post. It gets only those."
            action={{ label: opening ? 'Opening' : 'Choose videos', onPress: chooseFromPicker }}
            secondAction={
              Platform.OS === 'web'
                ? undefined
                : { label: 'Open iPhone Settings', onPress: () => void Linking.openSettings() }
            }
          />
        ) : (
          <EmptyState
            title="No videos yet"
            message="Videos you film show up here, newest first."
            action={
              library.access === 'limited'
                ? { label: 'Choose what Strae sees', onPress: () => void presentPermissionsPicker(['video']) }
                : undefined
            }
          />
        ))}

      {videos.length > 0 && (
        <>
          <FlatList
            data={videos}
            numColumns={pickGrid.columns}
            keyExtractor={({ id }) => id}
            columnWrapperStyle={styles.gap}
            contentContainerStyle={styles.gap}
            style={styles.grid}
            onEndReached={loadMore}
            renderItem={({ item }) => {
              const index = drafts.findIndex(({ video }) => video.id === item.id);
              return (
                <Tile video={item} number={index === -1 ? null : index + 1} full={full} onPress={() => pick(item)} />
              );
            }}
          />
          <View style={[styles.footer, { paddingBottom: Math.max(bottom, space.s16) }]}>
            {note !== null && (
              <Text type="footnote" color="ink3">
                {note}
              </Text>
            )}
            {library.kind === 'ready' && library.access !== 'all' && (
              <Button
                kind="secondary"
                size="medium"
                label="Choose more"
                working={opening}
                onPress={
                  library.access === 'limited' ? () => void presentPermissionsPicker(['video']) : chooseFromPicker
                }
              />
            )}
          </View>
        </>
      )}
    </View>
  );
}

type TileProps = { video: LibraryVideo; number: number | null; full: boolean; onPress: () => void };

const reasons = {
  'too-long': `Longer than ${clipRules.maxSeconds} seconds`,
  'too-short': `Shorter than ${clipRules.minSeconds} seconds`,
} as const;

function Tile({ video, number, full, onPress }: TileProps) {
  const problem = lengthProblem(video.seconds);
  const picked = number !== null;
  const length = clock(video.seconds);

  return (
    <PressScale
      accessibilityLabel={`Video, ${length}${problem ? `. ${reasons[problem]}` : picked ? `. Picked, number ${number}` : ''}`}
      aria-selected={picked}
      disabled={problem !== null || (full && !picked)}
      onPress={onPress}
      style={styles.tile}>
      <Image source={video.picture} contentFit="cover" recyclingKey={video.id} style={StyleSheet.absoluteFill} />
      <Shade />
      <View style={styles.tick}>
        <Tick on={picked} number={number ?? undefined} overPicture />
      </View>
      <Text type="footnoteStrong" color="white" style={styles.length}>
        {length}
      </Text>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  grid: {
    flexGrow: 0,
    flexShrink: 1,
  },
  gap: {
    gap: pickGrid.gap,
  },
  tile: {
    // A share of the row, so a last row of one or two keeps its size.
    width: `${100 / pickGrid.columns}%`,
    flexShrink: 1,
    aspectRatio: 1,
    overflow: 'hidden',
  },
  tick: {
    position: 'absolute',
    top: space.s8 - pickGrid.tickBorder,
    right: space.s8,
  },
  length: {
    position: 'absolute',
    right: space.s8,
    bottom: space.s4,
  },
  footer: {
    gap: space.s12,
    paddingTop: space.s12,
    paddingHorizontal: screenMargin,
  },
  loading: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  loadingTile: {
    width: `${100 / pickGrid.columns}%`,
    padding: pickGrid.gap / 2,
  },
  failed: {
    marginTop: space.s56,
    paddingHorizontal: screenMargin,
  },
});
