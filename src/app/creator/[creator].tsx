import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { DotsThree } from 'phosphor-react-native/src/icons/DotsThree';
import { Export } from 'phosphor-react-native/src/icons/Export';
import { LinkSimple } from 'phosphor-react-native/src/icons/LinkSimple';
import { Play } from 'phosphor-react-native/src/icons/Play';
import { useCallback, useState } from 'react';
import { FlatList, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Avatar } from '@/components/clip/avatar';
import { follow, useClipChanges } from '@/components/clip/clip-changes';
import { creatorLayout } from '@/components/clip/clip-layout';
import { ClipSheet, SheetRow, SheetRows } from '@/components/clip/clip-sheet';
import { videoFor } from '@/components/clip/sample-videos';
import { Shade } from '@/components/clip/shade';
import { copyLink, shareLink } from '@/components/clip/share';
import { Toast, useToast } from '@/components/clip/toast';
import { useLoaded } from '@/components/clip/use-loaded';
import { countParts, failureWords, formatCount, reasonOf, sinceMonth } from '@/components/clip/words';
import { Button } from '@/components/ui/button';
import { NavButton } from '@/components/ui/nav-button';
import { PressScale } from '@/components/ui/press-scale';
import { FailedState, LoadingShape, LoadingState } from '@/components/ui/states';
import { Text } from '@/components/ui/text';
import { BackButton, TopBar } from '@/components/ui/top-bar';
import { colors } from '@/constants/colors';
import { radius, screenMargin, size, space } from '@/constants/layout';
import { getFeed } from '@/lib/data/feed';
import { getCreator, getCreatorLink } from '@/lib/data/friends';
import type { Clip, Creator } from '@/lib/shapes';

export default function CreatorScreen() {
  const { creator: personId } = useLocalSearchParams<{ creator: string }>();
  const { width } = useWindowDimensions();
  const { toast, showToast } = useToast();
  const [menu, setMenu] = useState<'closed' | 'open' | 'leaving'>('closed');
  const load = useCallback(async () => {
    const [creator, clips] = await Promise.all([getCreator(personId), getFeed({ kind: 'creator', personId })]);
    return { creator, clips: clips.items, nextCursor: clips.nextCursor };
  }, [personId]);
  const { data, error, retry, setData } = useLoaded(load);
  const [copyAfterMenu, setCopyAfterMenu] = useState(false);

  const loadMore = async () => {
    if (!data || data.nextCursor === null) return;
    const cursor = data.nextCursor;
    // Taken off first, so reaching the end twice doesn't ask twice.
    setData({ ...data, nextCursor: null });
    try {
      const page = await getFeed({ kind: 'creator', personId }, cursor);
      setData({ ...data, clips: [...data.clips, ...page.items], nextCursor: page.nextCursor });
    } catch (failure) {
      setData(data);
      showToast({ text: failureWords(failure, 'see more clips', 'More clips didn’t load.') });
    }
  };

  const tileWidth = (width - creatorLayout.gridGap * (creatorLayout.gridColumns - 1)) / creatorLayout.gridColumns;

  return (
    <View style={styles.screen}>
      <TopBar
        left={<BackButton />}
        right={
          data && (
            <NavButton
              label="More"
              icon={<DotsThree size={size.icon} color={colors.ink} weight="bold" />}
              onPress={() => setMenu('open')}
            />
          )
        }
      />
      {error ? (
        <View style={styles.message}>
          <FailedState
            title={reasonOf(error) === 'not-found' ? 'This person isn’t here' : 'This page didn’t load'}
            message={failureWords(error, 'see who made a clip.', 'Nothing of yours is lost.')}
            onRetry={retry}
          />
        </View>
      ) : !data ? (
        <CreatorLoading />
      ) : (
        <FlatList
          data={data.clips}
          keyExtractor={(clip) => clip.id}
          numColumns={creatorLayout.gridColumns}
          columnWrapperStyle={styles.gridRow}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={
            <CreatorHeader
              creator={data.creator}
              onShare={() => void shareLink(getCreatorLink(personId), showToast)}
              onFailed={(text) => showToast({ text })}
            />
          }
          renderItem={({ item }) => <ClipTile clip={item} width={tileWidth} personId={personId} />}
          onEndReached={() => void loadMore()}
        />
      )}
      {menu !== 'closed' && (
        <ClipSheet
          visible={menu === 'open'}
          onClose={() => setMenu('leaving')}
          onClosed={() => {
            setMenu('closed');
            if (copyAfterMenu) void copyLink(getCreatorLink(personId), showToast);
            setCopyAfterMenu(false);
          }}>
          <SheetRows inset>
            <SheetRow
              title="Copy link"
              leading={<LinkSimple size={size.icon} color={colors.ink} />}
              onPress={() => {
                setCopyAfterMenu(true);
                setMenu('leaving');
              }}
            />
          </SheetRows>
        </ClipSheet>
      )}
      <Toast toast={toast} />
    </View>
  );
}

type CreatorHeaderProps = {
  creator: Creator;
  onShare: () => void;
  onFailed: (text: string) => void;
};

function CreatorHeader({ creator, onShare, onFailed }: CreatorHeaderProps) {
  const { person, bio, livesIn, postingSince } = creator;
  const { followed } = useClipChanges();
  const isFollowed = followed[person.id] ?? creator.isFollowed;
  const followers = creator.followerCount + Number(isFollowed) - Number(creator.isFollowed);
  const since = `osting since ${sinceMonth(postingSince)}`;

  const toggle = () =>
    follow(person.id, !isFollowed).catch((failure: unknown) =>
      onFailed(
        failureWords(
          failure,
          'follow people',
          isFollowed ? `You’re still following @${person.username}.` : `You’re not following @${person.username} yet.`,
        ),
      ),
    );

  return (
    <View style={styles.header}>
      <View style={styles.who}>
        <Avatar person={person} size={creatorLayout.avatar} type="headline" />
        <View style={styles.names}>
          <Text type="title1" accessibilityRole="header" numberOfLines={1}>
            @{person.username}
          </Text>
          <Text type="subhead" color="ink2">
            {livesIn ? `Lives in ${livesIn.name} · p${since}` : `P${since}`}
          </Text>
        </View>
      </View>
      {bio !== null && <Text style={styles.bio}>{bio}</Text>}
      <View style={styles.stats}>
        <Stat count={creator.clipCount} one="clip" many="clips" />
        <Stat count={creator.placeCount} one="place" many="places" />
        <Stat count={followers} one="follower" many="followers" />
      </View>
      <View style={styles.buttons}>
        <Button
          label={isFollowed ? 'Following' : 'Follow'}
          kind={isFollowed ? 'secondary' : 'primary'}
          size="medium"
          onPress={() => void toggle()}
          style={styles.follow}
        />
        <PressScale
          accessibilityLabel={`Share @${person.username}`}
          hitSlop={space.s4}
          onPress={onShare}
          style={styles.share}>
          <Export size={size.chevron} color={colors.ink} />
        </PressScale>
      </View>
    </View>
  );
}

function Stat({ count, one, many }: { count: number; one: string; many: string }) {
  const { number, unit } = countParts(count);
  return (
    <View accessible accessibilityLabel={`${count} ${count === 1 ? one : many}`}>
      <View style={styles.count}>
        <Text type="number">{number}</Text>
        {unit !== '' && (
          <Text type="subhead" color="ink2">
            {unit}
          </Text>
        )}
      </View>
      <Text type="caption" color="ink3">
        {count === 1 ? one : many}
      </Text>
    </View>
  );
}

function ClipTile({ clip, width, personId }: { clip: Clip; width: number; personId: string }) {
  return (
    <PressScale
      accessibilityLabel={`${clip.caption}, ${clip.viewCount} views`}
      onPress={() => router.push({ pathname: '/creator/[creator]/clips', params: { creator: personId, clip: clip.id } })}
      style={[styles.tile, { width, height: width * creatorLayout.gridRatio }]}>
      <Image
        source={clip.poster?.url ?? videoFor(clip.videoId)?.still}
        contentFit="cover"
        style={StyleSheet.absoluteFill}
      />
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

function CreatorLoading() {
  return (
    <LoadingState>
      <View style={styles.header}>
        <View style={styles.who}>
          <LoadingShape width={creatorLayout.avatar} height={creatorLayout.avatar} radius={radius.capsule} />
          <LoadingShape width="60%" height={space.s32} />
        </View>
        <View style={styles.bio}>
          <LoadingShape width="100%" height={space.s40} />
        </View>
        <View style={styles.stats}>
          <LoadingShape width="60%" height={space.s56} />
        </View>
        <View style={styles.buttons}>
          <LoadingShape width="100%" height={size.button.medium} radius={radius.capsule} />
        </View>
      </View>
    </LoadingState>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  message: {
    marginTop: space.s56,
    paddingHorizontal: screenMargin,
  },
  header: {
    paddingTop: space.s8,
    paddingHorizontal: screenMargin,
    paddingBottom: space.s16,
  },
  who: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s12,
  },
  names: {
    flex: 1,
  },
  bio: {
    marginTop: space.s12,
  },
  stats: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: creatorLayout.statGap,
    rowGap: space.s8,
    marginTop: space.s8,
  },
  count: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 2,
  },
  buttons: {
    flexDirection: 'row',
    gap: space.s8,
    marginTop: space.s16,
  },
  follow: {
    flex: 1,
  },
  share: {
    width: creatorLayout.shareWidth,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.capsule,
    backgroundColor: colors.s2,
  },
  gridRow: {
    gap: creatorLayout.gridGap,
    marginBottom: creatorLayout.gridGap,
  },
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
