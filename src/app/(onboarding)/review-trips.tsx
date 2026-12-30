import { Image } from 'expo-image';
import { impactAsync, ImpactFeedbackStyle } from 'expo-haptics';
import { Redirect, router } from 'expo-router';
import { AirplaneTilt } from 'phosphor-react-native/src/icons/AirplaneTilt';
import { useState } from 'react';
import { FlatList, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useDraft } from '@/components/onboarding/draft';
import { GlobePlace } from '@/components/onboarding/globe-place';
import { savePastTrips } from '@/components/onboarding/save-past-trips';
import { StepHeader } from '@/components/onboarding/step-header';
import { Tick } from '@/components/onboarding/tick';
import { TripSheet } from '@/components/onboarding/trip-sheet';
import { useHomes } from '@/components/onboarding/use-home';
import { useSaveStep } from '@/components/onboarding/use-save-step';
import { howMany, spelled, tripDates } from '@/components/onboarding/words';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { radius, screenMargin, size, space } from '@/constants/layout';
import {
  countsOf,
  coverOf,
  doubtAbout,
  firstDay,
  lastDay,
  lengthOf,
  merge,
  milesAway,
  nameOf,
  photosOf,
  type Doubt,
  type FoundTrip,
} from '@/lib/photo-import/trips';

/** 1.17 to 1.19. Trips are already ticked and near misses are not. Only ticked ones are kept. */
export default function ReviewTripsScreen() {
  const { bottom } = useSafeAreaInsets();
  const { draft, change } = useDraft();
  const { save, working, problem } = useSaveStep();
  const [open, setOpen] = useState<FoundTrip | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const homes = useHomes();
  const { trips } = draft;

  // The list is lost when the app closes, and reading the photos again is quick.
  const [hadTrips] = useState(trips.length > 0);
  if (!hadTrips) return <Redirect href="/photo-access" />;

  const update = (next: FoundTrip[]) => change({ trips: next });
  const doubts = trips.filter((trip) => trip.isOn && doubtAbout(trip, trips)).length;
  const kept = trips.filter(({ isOn }) => isOn);
  const nearMisses = trips.filter((trip) => !trip.isOn && trip.nearMiss).length;
  const { cities, countries, daysAway } = countsOf(kept);

  return (
    <View style={styles.screen}>
      <GlobePlace at="horizon" />
      <StepHeader
        end={
          <Button
            size="medium"
            label="Looks right"
            working={working}
            style={styles.done}
            onPress={() =>
              void save({ onboardingStep: 'visibility' }, () => router.push('/who-can-see'), () =>
                savePastTrips(draft, (savedIds) => change({ savedIds })),
              )
            }
          />
        }
      />
      <FlatList
        data={[...trips].reverse()}
        keyExtractor={({ id }) => id}
        contentContainerStyle={[styles.list, { paddingBottom: bottom + space.s24 }]}
        ListHeaderComponent={
          <View style={styles.title}>
            <Text type="largeTitle" accessibilityRole="header">
              {`${howMany(kept.length, 'trip')}${doubts > 0 ? ' found' : ''}`}
            </Text>
            <Text type="subhead" color="ink2" accessibilityLiveRegion="polite">
              {doubts > 0
                ? `${spelled(doubts)} ${doubts === 1 ? 'needs' : 'need'} a look. Tap any trip to change it.`
                : `${howMany(cities, 'city', 'cities')}, ${howMany(countries, 'country', 'countries')}, ${howMany(daysAway, 'day')} away.`}
            </Text>
            {nearMisses > 0 && (
              <Text type="subhead" color="ink2">
                {`${spelled(nearMisses)} ${nearMisses === 1 ? 'is' : 'are'} unticked: too short or too close to be sure.`}
              </Text>
            )}
            {!!problem && (
              <Text type="subhead" color="red" accessibilityRole="alert">
                {problem}
              </Text>
            )}
          </View>
        }
        ItemSeparatorComponent={Hairline}
        ListFooterComponent={
          <View style={styles.foot}>
            <Text type="footnote" color="ink3">
              Missing one?
            </Text>
            <Pressable accessibilityRole="button" hitSlop={space.s12} onPress={() => router.push('/places-by-hand')}>
              <Text type="footnote" style={styles.link}>
                Add a trip by hand
              </Text>
            </Pressable>
          </View>
        }
        renderItem={({ item: trip }) => (
          <TripRow
            trip={trip}
            doubt={trip.isOn || trip.nearMiss ? doubtAbout(trip, trips) : null}
            onOpen={() => {
              setOpen(trip);
              setIsOpen(true);
            }}
            onToggle={() => {
              if (Platform.OS !== 'web') void impactAsync(ImpactFeedbackStyle.Light);
              update(trips.map((each) => (each === trip ? { ...trip, isOn: !trip.isOn } : each)));
            }}
            onFix={(doubt) =>
              update(
                doubt.kind === 'near-miss'
                  ? trips.map((each) => (each === trip ? { ...trip, isOn: true } : each))
                  : merge(trips, doubt.with, trip),
              )
            }
          />
        )}
        style={styles.fill}
      />
      <TripSheet
        // Renaming a city makes a new copy of the trip, and the sheet stays open on it.
        trip={trips.find(({ id }) => id === open?.id) ?? open}
        visible={isOpen}
        trips={trips}
        homes={homes ?? null}
        onChange={update}
        onClose={() => setIsOpen(false)} />
    </View>
  );
}

type TripRowProps = {
  trip: FoundTrip;
  doubt: Doubt | null;
  onOpen: () => void;
  onToggle: () => void;
  onFix: (doubt: Doubt) => void;
};

function TripRow({ trip, doubt, onOpen, onToggle, onFix }: TripRowProps) {
  const name = nameOf(trip);
  const dates = tripDates(firstDay(trip), lastDay(trip));
  const facts = `${howMany(lengthOf(trip), 'day')} · ${howMany(photosOf(trip), 'photo')}`;
  return (
    <View style={styles.trip}>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${name}, ${dates}, ${facts}`}
          accessibilityHint="Changes this trip"
          onPress={onOpen}
          // A near miss starts unticked and still has to be read, so it isn't dimmed.
          style={[styles.row, styles.fill, !trip.isOn && !trip.nearMiss && styles.off]}>
          <View style={styles.picture}>
            {doubt?.kind === 'near-miss' && doubt.isLayover ? (
              <AirplaneTilt size={size.icon} color={colors.ink2} />
            ) : (
              <Image source={coverOf(trip)} contentFit="cover" recyclingKey={trip.id} style={StyleSheet.absoluteFill} />
            )}
          </View>
          <View style={styles.fill}>
            <Text type="headline">{name}</Text>
            <Text type="subhead" color="ink2">
              {dates}
            </Text>
            <Text type="footnote" color="ink3">
              {facts}
            </Text>
          </View>
        </Pressable>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: trip.isOn }}
          accessibilityLabel={`Keep ${name}`}
          hitSlop={space.s12}
          onPress={onToggle}>
          <Tick isOn={trip.isOn} />
        </Pressable>
      </View>
      {doubt && (
        <View style={styles.doubt}>
          <View style={styles.dot} />
          <Text type="footnote" color="ink2" style={styles.fill}>
            {why(doubt, trip)}
          </Text>
          <Pressable accessibilityRole="button" hitSlop={space.s12} onPress={() => onFix(doubt)}>
            <Text type="footnoteStrong">{doubt.kind === 'near-miss' ? 'Add' : 'Merge'}</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

function why(doubt: Doubt, trip: FoundTrip): string {
  if (doubt.kind === 'near-miss') {
    if (doubt.isLayover) return `${howMany(photosOf(trip), 'photo')} in one day. A layover?`;
    if (doubt.why === 'no-night') return 'Photos on one day only. Did you stay the night?';
    return `${howMany(lengthOf(trip) - 1, 'night')}, ${howMany(milesAway(trip), 'mile')} from ${trip.from.name}. A trip?`;
  }
  const { daysApart } = doubt;
  const starts = daysApart === 0 ? 'Starts the day' : daysApart === 1 ? 'Starts the day after' : `Starts ${daysApart} days after`;
  return `${starts} ${nameOf(doubt.with)} ends. One trip?`;
}

const Hairline = () => <View style={styles.hairline} />;

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg2,
  },
  fill: {
    flex: 1,
  },
  done: {
    minHeight: size.navButton,
  },
  list: {
    paddingTop: space.s40,
    paddingHorizontal: screenMargin,
  },
  title: {
    gap: space.s4,
    marginBottom: space.s16,
  },
  trip: {
    gap: space.s8,
    paddingVertical: space.s12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s12,
  },
  off: {
    opacity: 0.5,
  },
  picture: {
    width: size.thumbnail,
    height: size.thumbnail,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.thumbnail,
    overflow: 'hidden',
    backgroundColor: colors.s2,
  },
  doubt: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: space.s8,
    paddingLeft: size.thumbnail + space.s12,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: radius.capsule,
    backgroundColor: colors.tide,
  },
  hairline: {
    height: size.hairline,
    backgroundColor: colors.line,
  },
  foot: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.s4,
    paddingTop: space.s20,
  },
  link: {
    textDecorationLine: 'underline',
  },
});
