import { Redirect, router } from 'expo-router';
import { useEffect, useMemo, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, ReduceMotion } from 'react-native-reanimated';

import { Counts } from '@/components/onboarding/counts';
import { useDraft } from '@/components/onboarding/draft';
import { bestView, globeOf, tripsOnGlobe } from '@/components/onboarding/globe-data';
import { GlobePage } from '@/components/onboarding/globe-page';
import { savePastTrips } from '@/components/onboarding/save-past-trips';
import { count, progress } from '@/components/onboarding/sizes';
import { useHome } from '@/components/onboarding/use-home';
import { usePhotoImport } from '@/components/onboarding/use-photo-import';
import { useSaveStep } from '@/components/onboarding/use-save-step';
import { howMany, monthOf } from '@/components/onboarding/words';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { radius, space } from '@/constants/layout';
import { timings } from '@/constants/motion';
import { chooseMorePhotos } from '@/lib/photo-import/library';
import { countsOf, firstDay, lengthOf, nameOf, photosOf, stopsOf } from '@/lib/photo-import/trips';

/** 1.15, 1.16 and 1.21: trips appear one by one as the photos are read, then what was found. */
export default function PhotoImportScreen() {
  const home = useHome();
  const { draft, change } = useDraft();
  const { save, working, problem } = useSaveStep();
  const found = usePhotoImport(home, (trips) => change({ trips }));
  const { phase, access, total, read, skipped, hurry, again } = found;
  const isLimited = access === 'limited';
  // The review may have changed them since.
  const trips = phase === 'done' ? draft.trips : found.trips;
  const newest = phase === 'reading' ? trips[trips.length - 1] : undefined;

  const { data, facing, counts } = useMemo(
    () => ({
      data: globeOf(tripsOnGlobe(trips), home ?? null),
      facing: newest
        ? bestView(stopsOf(newest).map(({ city }) => city))
        : trips.length > 0
          ? bestView([...(home ? [home] : []), ...trips.flatMap((trip) => stopsOf(trip).map(({ city }) => city))])
          : (home ?? null),
      counts: countsOf(trips),
    }),
    [home, newest, trips],
  );

  const stopWatching = useRef<(() => void) | null>(null);
  useEffect(() => () => stopWatching.current?.(), []);

  if (home === null) return <Redirect href="/home-area" />;

  const byHand = () => router.push('/places-by-hand');
  const finish = () =>
    void save({ onboardingStep: 'visibility' }, () => router.push('/who-can-see'), () =>
      savePastTrips(draft, (savedIds) => change({ savedIds })),
    );

  const footer =
    phase === 'reading' ? undefined : phase === 'failed' ? (
      <>
        <Button label="Try again" onPress={again} />
        <Button kind="text" label="Add places by hand" onPress={byHand} />
      </>
    ) : isLimited ? (
      <>
        <Button label="Continue" working={working} onPress={finish} />
        <Button
          kind="secondary"
          label="Select more photos"
          onPress={() => {
            stopWatching.current?.();
            stopWatching.current = chooseMorePhotos(again);
          }}
        />
        <Button kind="text" label="Add places by hand" onPress={byHand} />
      </>
    ) : trips.length > 0 ? (
      <Button label="Review them" onPress={() => router.push('/review-trips')} />
    ) : (
      <>
        <Button label="Add places by hand" onPress={byHand} />
        <Button kind="text" label="Continue" working={working} onPress={finish} />
      </>
    );

  const page = (
    <GlobePage
      globe={{
        at: 'high',
        data,
        home,
        facing,
        // While photos are read, each new route draws itself. The plane follows once they are all in.
        plane: phase === 'done',
        newest: newest?.id,
        names: newest ? 3 : isLimited ? 5 : 0,
      }}
      done={0.94}
      canGoBack={phase !== 'reading' && (isLimited || trips.length === 0)}
      problem={problem}
      footer={footer}>
      {phase === 'failed' ? (
        <Words title="Your photos could not be read" says="Nothing was changed or lost." />
      ) : (
        <>
          {phase === 'done' ? (
            <Words
              title={
                trips.length === 0
                  ? 'No trips found'
                  : isLimited
                    ? `${howMany(trips.length, 'trip')} from ${howMany(total, 'photo')}`
                    : `${howMany(trips.length, 'trip')} found`
              }
              says={isLimited && trips.length > 0 ? undefined : whatWasSkipped(skipped)}
            />
          ) : newest ? (
            <Words
              key={newest.id}
              title={nameOf(newest)}
              says={[monthOf(firstDay(newest)), howMany(lengthOf(newest), 'day'), howMany(photosOf(newest), 'photo')].join(' · ')}
            />
          ) : (
            <Words title="Reading dates and places" says="Oldest first" />
          )}
          <Counts {...counts} />
          {phase === 'reading' && (
            <View
              accessible
              accessibilityRole="progressbar"
              accessibilityLabel="Photos read. Nothing leaves this iPhone"
              accessibilityValue={{ min: 0, max: Math.max(1, total), now: read }}
              style={styles.reading}>
              <View style={styles.track}>
                <View style={[styles.read, { width: `${total === 0 ? 0 : (read / total) * 100}%` }]} />
              </View>
              <Text type="footnote" color="ink3" style={styles.center}>
                {total === 0
                  ? 'Nothing leaves this iPhone'
                  : `${read.toLocaleString('en-US')} of ${howMany(total, 'photo')} · nothing leaves this iPhone`}
              </Text>
            </View>
          )}
        </>
      )}
    </GlobePage>
  );

  if (phase !== 'reading') return page;
  // Any reveal can be skipped with a tap (DESIGN.md section 6).
  return (
    <Pressable accessible={false} onPress={hurry} style={styles.fill}>
      <View pointerEvents="none" style={styles.fill}>
        {page}
      </View>
    </Pressable>
  );
}

function Words({ title, says }: { title: string; says?: string }) {
  return (
    <Animated.View
      accessibilityLiveRegion="polite"
      entering={FadeIn.duration(timings.slowFade * 1000).reduceMotion(ReduceMotion.Never)}
      style={styles.words}>
      <Text type="title2" accessibilityRole="header" style={styles.center}>
        {title}
      </Text>
      {!!says && (
        <Text type="subhead" color="ink2" style={styles.center}>
          {says}
        </Text>
      )}
    </Animated.View>
  );
}

function whatWasSkipped({ nearHome, withoutPlace }: { nearHome: number; withoutPlace: number }): string {
  return [
    nearHome > 0 && `${howMany(nearHome, 'photo')} near home ${nearHome === 1 ? 'was' : 'were'} skipped.`,
    withoutPlace > 0 && `${nearHome > 0 ? withoutPlace.toLocaleString('en-US') : howMany(withoutPlace, 'photo')} had no place saved.`,
  ]
    .filter(Boolean)
    .join(' ');
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  words: {
    gap: space.s4,
  },
  center: {
    textAlign: 'center',
  },
  reading: {
    gap: space.s12,
    marginTop: space.s20,
    paddingHorizontal: count.inset,
  },
  track: {
    height: progress.height,
    borderRadius: radius.capsule,
    backgroundColor: colors.grabber,
    overflow: 'hidden',
  },
  read: {
    height: '100%',
    backgroundColor: colors.ink,
  },
});
