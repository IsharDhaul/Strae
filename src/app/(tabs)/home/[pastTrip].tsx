// A finished trip (mock 2.5): its route on a real map, then city by city with the score you gave.
// The exact dates and the photos stay on the phone and need the photo import, which S2 builds.

import { router, useLocalSearchParams } from 'expo-router';
import { Export } from 'phosphor-react-native/src/icons/Export';
import { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { asSampleName, loadSampleHome } from '@/components/home/sample';
import { PastTripMap } from '@/components/home/past-trip-map';
import { pastMap } from '@/components/home/sizes';
import { whenOf } from '@/components/home/words';
import { Shade } from '@/components/trips/photo';
import { useLoad, whatHappened } from '@/components/trips/use-load';
import { counted } from '@/components/trips/words';
import { Button } from '@/components/ui/button';
import { NavButton } from '@/components/ui/nav-button';
import { PressScale } from '@/components/ui/press-scale';
import { EmptyState, FailedState, LoadingShape, LoadingState } from '@/components/ui/states';
import { Text } from '@/components/ui/text';
import { BackButton, TopBar } from '@/components/ui/top-bar';
import { colors } from '@/constants/colors';
import { screenMargin, size, space } from '@/constants/layout';
import { useEntry } from '@/hooks/use-entry';
import { getPastTrip } from '@/lib/data/globe';
import { DataError } from '@/lib/shapes';

export default function PastTripScreen() {
  const { top, bottom } = useSafeAreaInsets();
  const { account } = useEntry();
  const params = useLocalSearchParams<{ pastTrip: string; sample?: string }>();
  const id = params.pastTrip;
  const sample = asSampleName(params.sample);
  const load = useCallback(async () => {
    if (!sample) return getPastTrip(id);
    const found = (await loadSampleHome(sample)).trips.find((trip) => trip.id === id);
    if (!found) throw new DataError('not-found');
    return found;
  }, [id, sample]);
  const { data: trip, error, reload } = useLoad(load);
  const [isScrolled, setIsScrolled] = useState(false);
  const cities = useMemo(() => trip?.stops.map((stop) => stop.city) ?? [], [trip]);

  if (!trip) {
    return (
      <View style={styles.screen}>
        <TopBar left={<BackButton />} />
        {error?.reason === 'not-found' ? (
          <EmptyState title="This trip isn’t here" message="It may have been removed from your globe." />
        ) : (
          <View style={styles.loading}>
            {error ? (
              <FailedState
                title="This trip didn’t load"
                message={whatHappened(error, 'Your trips are safe.')}
                onRetry={() => void reload()}
              />
            ) : (
              <LoadingState>
                <LoadingShape width="100%" height={pastMap.height} />
              </LoadingState>
            )}
          </View>
        )}
      </View>
    );
  }

  const numbers = [
    ...(trip.days === null ? [] : [{ value: trip.days, label: trip.days === 1 ? 'day' : 'days' }]),
    { value: cities.length, label: cities.length === 1 ? 'city' : 'cities' },
  ];
  const when = whenOf(trip.month);
  const share = () => router.push('/cards');

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: bottom + space.s40 }}
        onScroll={(event) => setIsScrolled(event.nativeEvent.contentOffset.y > pastMap.height - top - size.navButton)}
        scrollEventThrottle={16}>
        <View style={styles.map}>
          <PastTripMap cities={cities} />
          <View style={styles.mapFade}>
            <Shade from="bottom" color="bg" opacity={1} />
          </View>
          <Text type="caption2" color="ink3" style={styles.credit}>
            © OpenStreetMap
          </Text>
        </View>

        <View style={styles.words}>
          <Text type="largeTitle" accessibilityRole="header">
            {trip.name}
          </Text>
          {when && (
            <Text type="subhead" color="ink2">
              {when}
            </Text>
          )}
          <View style={styles.numbers}>
            {numbers.map(({ value, label }) => (
              <View key={label} accessible accessibilityLabel={`${value} ${label}`}>
                <Text type="number">{value}</Text>
                <Text type="caption" color="ink3">
                  {label}
                </Text>
              </View>
            ))}
          </View>

          {trip.stops.map(({ city, days, score }, index) => (
            <View key={`${city.id}-${index}`} style={[styles.stop, index > 0 && styles.between]}>
              <View style={styles.grow}>
                <Text type="headline">{city.name}</Text>
                {days !== null && (
                  <Text type="subhead" color="ink2">
                    {counted(days, 'day')}
                  </Text>
                )}
              </View>
              {score !== null && (
                <PressScale
                  accessibilityLabel={`${city.name}, you scored it ${score.toFixed(1)}. Rank it again`}
                  hitSlop={space.s12}
                  onPress={() => router.push('/been')}>
                  <Text type="title2">{score.toFixed(1)}</Text>
                </PressScale>
              )}
            </View>
          ))}

          <Text type="footnote" color="ink3" style={styles.privacy}>
            {account?.visibility === 'only-me' || !account
              ? 'Only you can see this trip.'
              : 'Friends see the cities and your scores.'}
          </Text>
          <Button label="Make a story card" kind="secondary" onPress={share} style={styles.card} />
        </View>
      </ScrollView>

      <View style={styles.bar}>
        {isScrolled && (
          <>
            <Shade from="top" color="bg" opacity={1} />
            <View style={[styles.smallTitle, { top }]}>
              <Text type="headline" numberOfLines={1}>
                {trip.name}
              </Text>
            </View>
          </>
        )}
        <TopBar
          left={<BackButton />}
          right={
            <NavButton
              label={`Share ${trip.name}`}
              icon={<Export size={size.iconSmall} color={colors.ink} />}
              onPress={share}
            />
          }
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  loading: { paddingTop: space.s40, paddingHorizontal: screenMargin },
  map: { height: pastMap.height },
  mapFade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: pastMap.fade, pointerEvents: 'none' },
  credit: { position: 'absolute', right: space.s8, bottom: pastMap.overlap + space.s4 },
  words: { marginTop: -pastMap.overlap, paddingHorizontal: screenMargin },
  numbers: { flexDirection: 'row', gap: space.s32, marginTop: space.s16, marginBottom: space.s12 },
  stop: { flexDirection: 'row', alignItems: 'center', gap: space.s12, paddingVertical: space.s16 },
  between: { borderTopWidth: size.hairline, borderTopColor: colors.line },
  grow: { flex: 1 },
  privacy: { marginTop: space.s16 },
  card: { marginTop: space.s16 },
  bar: { position: 'absolute', top: 0, left: 0, right: 0, pointerEvents: 'box-none' },
  smallTitle: {
    position: 'absolute',
    left: size.navButton + space.s32,
    right: size.navButton + space.s32,
    height: size.navButton,
    alignItems: 'center',
    justifyContent: 'center',
    pointerEvents: 'none',
  },
});
