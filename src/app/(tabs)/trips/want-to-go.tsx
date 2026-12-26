import { router } from 'expo-router';
import { Plus } from 'phosphor-react-native/src/icons/Plus';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { PhotoFill, Shade } from '@/components/trips/photo';
import { titleTop, wantPhoto } from '@/components/trips/sizes';
import { useLoad, whatHappened } from '@/components/trips/use-load';
import { cityOf, counted, joined, nameOf, photoOf, wantLine } from '@/components/trips/words';
import { NavButton } from '@/components/ui/nav-button';
import { PressScale } from '@/components/ui/press-scale';
import { EmptyState, FailedState, LoadingShape, LoadingState, OfflineNotice } from '@/components/ui/states';
import { Text } from '@/components/ui/text';
import { BackButton, TopBar } from '@/components/ui/top-bar';
import { colors } from '@/constants/colors';
import { dock, radius, screenMargin, size, space } from '@/constants/layout';
import { getTrips, getWantToGo } from '@/lib/data/trips';
import type { WantToGo } from '@/lib/shapes';

async function loadWants() {
  const [wants, trips] = await Promise.all([getWantToGo(), getTrips()]);
  return { wants, draftCityIds: trips.filter((trip) => trip.startsOn === null).map((trip) => trip.destination.id) };
}

const openSearch = () => router.navigate('/search');

/** Want to go (mock 4.27, empty 9.3). Starting a trip from one of these is under Where on New trip. */
export default function WantToGoScreen() {
  const { data, error, reload } = useLoad(loadWants);

  let content: ReactNode;
  if (data === null) {
    content = error ? (
      <View style={styles.failed}>
        <FailedState
          title="Your places didn’t load"
          message={whatHappened(error, 'Everything you saved is safe.')}
          onRetry={() => void reload()}
        />
      </View>
    ) : (
      <View style={styles.content}>
        <LoadingState>
          <View style={styles.cards}>
            <LoadingShape width="100%" height={wantPhoto.tall} radius={radius.card} />
            <LoadingShape width="100%" height={wantPhoto.tall} radius={radius.card} />
            <LoadingShape width="100%" height={wantPhoto.short} radius={radius.card} />
          </View>
        </LoadingState>
      </View>
    );
  } else if (data.wants.length === 0) {
    content = (
      <EmptyState
        belowTitle
        title="Nothing saved"
        message="Tap the bookmark on any place or clip and it lands here."
        secondAction={{ label: 'Search places', onPress: openSearch }}
      />
    );
  } else {
    const { wants, draftCityIds } = data;
    const fromClips = wants.filter(({ why }) => why.kind === 'clip').length;
    content = (
      <ScrollView contentContainerStyle={styles.content}>
        {error && <OfflineNotice message={whatHappened(error, 'This is your list as it was.')} />}
        <Text type="subhead" color="ink2">
          {joined(counted(wants.length, 'place'), fromClips > 0 ? `${fromClips} came from clips` : null)}
        </Text>
        <View style={styles.cards}>
          {wants.map((want, index) => (
            <WantCard
              key={want.id}
              want={want}
              hasDraft={draftCityIds.includes(cityOf(want.what).id)}
              height={index < wantPhoto.tallCount ? wantPhoto.tall : wantPhoto.short}
            />
          ))}
        </View>
      </ScrollView>
    );
  }

  return (
    <View style={styles.screen}>
      <TopBar
        left={<BackButton />}
        right={
          <NavButton
            label="Add a place"
            icon={<Plus size={size.iconSmall} color={colors.ink} weight="bold" />}
            onPress={openSearch}
          />
        }
      />
      <Text type="largeTitle" accessibilityRole="header" style={styles.title}>
        Want to go
      </Text>
      {content}
    </View>
  );
}

function WantCard({ want, hasDraft, height }: { want: WantToGo; hasDraft: boolean; height: number }) {
  const { what } = want;
  const line = wantLine(want, hasDraft);
  const id = what.kind === 'city' ? String(what.city.id) : what.place.id;
  return (
    <PressScale
      accessibilityLabel={`${nameOf(what)}, ${line}`}
      onPress={() => router.push({ pathname: '/place/[place]', params: { place: id, kind: what.kind } })}
      style={[styles.card, { minHeight: height }]}>
      <PhotoFill photo={photoOf(what)} />
      <Shade from="bottom" color="bg3" />
      <Text type="title2" color="white" numberOfLines={1}>
        {nameOf(what)}
      </Text>
      <Text type="footnote" color="white" numberOfLines={1}>
        {line}
      </Text>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  title: {
    marginTop: titleTop,
    paddingHorizontal: screenMargin,
  },
  content: {
    paddingTop: space.s4 / 2,
    paddingHorizontal: screenMargin,
    paddingBottom: dock.bottom + dock.height + space.s24,
  },
  failed: {
    marginTop: space.s40,
    paddingHorizontal: screenMargin,
  },
  cards: {
    gap: wantPhoto.gap,
    marginTop: space.s20,
  },
  card: {
    justifyContent: 'flex-end',
    overflow: 'hidden',
    gap: space.s4,
    padding: wantPhoto.padding,
    paddingBottom: wantPhoto.paddingBottom,
    borderRadius: radius.card,
    backgroundColor: colors.s2,
  },
});
