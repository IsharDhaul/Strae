// Home (mock 2.1 to 2.4, 2.7 to 2.9): the person's own globe, what it adds up to, and the sheets a
// light and the miles open. In a development build, strae://home?sample=trips shows made-up data.

import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { Bell } from 'phosphor-react-native/src/icons/Bell';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Toast, useToast } from '@/components/clip/toast';
import { failureWords } from '@/components/clip/words';
import { Globe, type GlobeProps } from '@/components/globe';
import { globeDataOf, loadHome, type HomeData } from '@/components/home/data';
import { MilesSheet } from '@/components/home/miles-sheet';
import { PlaceSheet } from '@/components/home/place-sheet';
import { asSampleName, loadSampleHome, sampleNames } from '@/components/home/sample';
import { AmongFriends, Counts, InviteCard, Lately, NextTrip, Years, YourCities } from '@/components/home/sections';
import { bellDot, captionHeight, globeShape, globeTop, mockWidth, sheetAfterTurn } from '@/components/home/sizes';
import { useMiles } from '@/components/home/use-miles';
import { dayAndMonth, whenOf } from '@/components/home/words';
import { pageOf } from '@/components/place/subject';
import { Shade } from '@/components/trips/photo';
import { useLoad, whatHappened } from '@/components/trips/use-load';
import { joined } from '@/components/trips/words';
import { Button } from '@/components/ui/button';
import { NavButton } from '@/components/ui/nav-button';
import { FailedState, LoadingShape, LoadingState, OfflineNotice } from '@/components/ui/states';
import { Text } from '@/components/ui/text';
import { ProfileButton, TopBar } from '@/components/ui/top-bar';
import { Wordmark } from '@/components/ui/wordmark';
import { colors } from '@/constants/colors';
import { dock, radius, screenMargin, size, space } from '@/constants/layout';
import { joinTrip } from '@/lib/data/trips';
import { today } from '@/lib/dates';
import { currentHomes, pastHomes } from '@/lib/homes';
import { forgetInvite, onInviteKept } from '@/lib/pending-invite';
import type { City } from '@/lib/shapes';

type Leg = Parameters<NonNullable<GlobeProps['onLegChange']>>[0];

export default function HomeScreen() {
  const params = useLocalSearchParams<{ sample?: string }>();
  const sample = asSampleName(params.sample);
  const load = useCallback(() => (sample ? loadSampleHome(sample) : loadHome()), [sample]);
  // A fresh screen for each, so nothing made up is ever left beside what is real.
  return <HomeView key={sample ?? 'mine'} load={load} sample={sample} />;
}

type HomeViewProps = { load: () => Promise<HomeData>; sample: string | null };

function HomeView({ load, sample }: HomeViewProps) {
  const { top } = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isFocused = useIsFocused();
  const reducedMotion = useReducedMotion();
  const { toast, showToast } = useToast();
  const { data, error, reload } = useLoad(load);
  const [scrolled, setScrolled] = useState(0);
  const [leg, setLeg] = useState<Leg | null>(null);
  const [picked, setPicked] = useState<City | null>(null);
  const [isPlaceOpen, setIsPlaceOpen] = useState(false);
  const [isMilesOpen, setIsMilesOpen] = useState(false);
  const [isInviteHidden, setIsInviteHidden] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const rise = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** Where to go once the sheet has left, because a screen pushed under it would stay hidden */
  const afterSheet = useRef<(() => void) | null>(null);

  const countsMiles = sample === null && data !== null && !data.account.isUnder18;
  const onCounted = useCallback(() => void reload(), [reload]);
  const { counting, ask } = useMiles(countsMiles, onCounted);

  useEffect(() => () => clearTimeout(rise.current), []);

  const scale = width / mockWidth;
  const globeHeight = width * globeShape.height;

  // The same cities must stay the same object, or every reload would send the plane back to its start.
  const globeKey = data ? JSON.stringify(globeDataOf(data)) : null;
  const globeData = useMemo(() => (globeKey ? (JSON.parse(globeKey) as ReturnType<typeof globeDataOf>) : null), [globeKey]);
  const pickedTrip = useMemo(
    () => (picked && data?.trips.find((trip) => trip.stops.some((stop) => stop.city.id === picked.id))) || null,
    [data, picked],
  );
  const homes = data?.starts?.homes;
  const marks = useMemo(() => homes && { homes: currentHomes(homes), pastHomes: pastHomes(homes) }, [homes]);
  // While a place is open its trip is the only route, so it stands out.
  const shownData = useMemo(() => {
    if (!globeData || !isPlaceOpen || !pickedTrip) return globeData;
    const routes = globeData.routes.filter((route) => route.pastTripId === pickedTrip.id);
    return routes.length > 0 ? { ...globeData, routes } : globeData;
  }, [globeData, isPlaceOpen, pickedTrip]);

  const onPressCity = useCallback(
    (city: City) => {
      setPicked(city);
      clearTimeout(rise.current);
      rise.current = setTimeout(() => setIsPlaceOpen(true), reducedMotion ? 0 : sheetAfterTurn);
    },
    [reducedMotion],
  );

  const leaveSheet = (next: () => void) => {
    afterSheet.current = next;
    setIsPlaceOpen(false);
  };

  const join = async (token: string) => {
    if (sample) return showToast({ text: 'A sample invite can’t be joined' });
    setIsJoining(true);
    try {
      const trip = await joinTrip(token);
      notNow();
      router.push({ pathname: '/trips/[trip]', params: { trip: trip.id } });
      void reload();
    } catch (failure) {
      showToast({ text: failureWords(failure, 'join this trip.', 'You haven’t joined it.') });
    } finally {
      setIsJoining(false);
    }
  };

  // A link tapped while Home is already here.
  useEffect(() => onInviteKept(() => {
    setIsInviteHidden(false);
    void reload();
  }), [reload]);

  const notNow = () => {
    setIsInviteHidden(true);
    if (!sample) void forgetInvite().catch((failure: unknown) => console.warn('The invite could not be forgotten', failure));
  };

  const isEmpty = data !== null && data.trips.length === 0 && data.globe.lights.length === 0;
  const isScrolled = scrolled > globeHeight / 2;
  // The plane's trip, for the month under the caption.
  const flown = leg && data?.trips.find((trip) => trip.id === leg.pastTripId);
  const invite = isInviteHidden ? null : (data?.invite ?? null);

  return (
    <View style={styles.screen}>
      {data === null ? (
        error ? (
          <View style={[styles.failed, { paddingTop: top + size.navButton + space.s40 }]}>
            <FailedState
              title="Your globe didn’t load"
              message={whatHappened(error, 'Your trips are safe.')}
              onRetry={() => void reload()}
            />
          </View>
        ) : (
          <LoadingHome top={top + globeTop} height={globeHeight} />
        )
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingTop: top + globeTop, paddingBottom: dock.bottom + dock.height + space.s24 }}
          onScroll={(event) => setScrolled(event.nativeEvent.contentOffset.y)}
          scrollEventThrottle={16}
          showsVerticalScrollIndicator={false}>
          <View style={{ height: globeHeight }}>
            <Globe
              data={shownData}
              homes={marks?.homes}
              pastHomes={marks?.pastHomes}
              width={width}
              height={globeHeight}
              radius={width * globeShape.radius}
              middle={width * globeShape.middle}
              active={isFocused && scrolled < globeHeight}
              onLegChange={setLeg}
              onPressCity={onPressCity}
            />
            <View pointerEvents="none" style={[styles.caption, { top: globeHeight - captionHeight * scale }]}>
              {isEmpty ? (
                <>
                  <Text type="title3">Nowhere yet</Text>
                  <Text type="footnote" color="ink3">
                    Your globe fills as you go
                  </Text>
                </>
              ) : (
                leg &&
                flown &&
                !isPlaceOpen &&
                (shownData?.routes.length ?? 0) > 0 && (
                  <>
                    <Text type="title3" numberOfLines={1}>
                      {leg.from.name} to {leg.to.name}
                    </Text>
                    <Text type="footnote" color="ink3">
                      {joined(whenOf(flown.month), `leg ${leg.index + 1} of ${leg.count}`)}
                    </Text>
                  </>
                )
              )}
            </View>
          </View>

          <View style={styles.under}>
            {error && <OfflineNotice message={whatHappened(error, 'This is your globe as it was.')} />}
            <Counts data={data} isEmpty={isEmpty} onPressMiles={() => setIsMilesOpen(true)} />

            {sample && <SampleSwitch />}

            {isEmpty && (
              <View style={styles.fill}>
                {/* Adding trips after sign-up is in Settings (S14), which isn't built yet. */}
                <Button label="Add where you’ve been" onPress={() => router.push('/settings')} />
                <Button label="Read my photos instead" kind="secondary" onPress={() => router.push('/settings')} />
              </View>
            )}

            {invite ? (
              <InviteCard
                invite={invite}
                joining={isJoining}
                onJoin={() => void join(invite.token)}
                onNotNow={notNow}
              />
            ) : (
              data.next && <NextTrip trip={data.next} />
            )}

            {data.scroll.standing && <AmongFriends standing={data.scroll.standing} myId={data.account.id} />}
            {data.scroll.bestCities.length > 0 && (
              <YourCities cities={data.scroll.bestCities} total={data.globe.counts.cities} />
            )}
            {data.scroll.years.length > 0 && <Years years={data.scroll.years} />}
            {data.scroll.friendActivity.length > 0 && <Lately activity={data.scroll.friendActivity} />}

            {!isEmpty && (
              <Text type="footnote" color="ink3" style={styles.footer}>
                {data.account.joinedOn === today()
                  ? 'Miles start counting today.'
                  : `Miles are counted from ${dayAndMonth(data.account.joinedOn)}, the day you joined.`}
              </Text>
            )}
          </View>
        </ScrollView>
      )}

      <View style={styles.bar}>
        {isScrolled && (
          <>
            <Shade from="top" color="bg" opacity={1} />
            <View style={[styles.smallTitle, { top }]}>
              <Text type="headline">Home</Text>
            </View>
          </>
        )}
        <TopBar
          alignToContent
          left={<Wordmark />}
          right={
            <>
              <View>
                <NavButton
                  label={data?.hasUnread ? 'Notifications, unread' : 'Notifications'}
                  icon={<Bell size={size.iconSmall} color={colors.ink} />}
                  onPress={() => router.push('/notifications')}
                />
                {data?.hasUnread && <View pointerEvents="none" style={styles.dot} />}
              </View>
              <ProfileButton />
            </>
          }
        />
      </View>

      <PlaceSheet
        visible={isPlaceOpen && isFocused}
        city={picked}
        accountId={sample ? null : (data?.account.id ?? null)}
        trip={pickedTrip}
        isWanted={!pickedTrip && !!data?.globe.rings.some((ring) => ring.id === picked?.id)}
        onClose={() => setIsPlaceOpen(false)}
        onClosed={() => {
          const next = afterSheet.current;
          afterSheet.current = null;
          next?.();
        }}
        onOpenTrip={(pastTrip) =>
          leaveSheet(() =>
            router.push({ pathname: '/home/[pastTrip]', params: sample ? { pastTrip, sample } : { pastTrip } }),
          )
        }
        onAbout={(city) =>
          leaveSheet(() => {
            const page = pageOf({ kind: 'city', city });
            page.remember();
            router.push(page.href);
          })
        }
      />
      {data && (
        <MilesSheet
          visible={isMilesOpen && isFocused}
          onClose={() => setIsMilesOpen(false)}
          data={data}
          counting={counting}
          onCount={() => {
            setIsMilesOpen(false);
            if (sample) showToast({ text: 'A sample never asks for your location' });
            else void ask();
          }}
        />
      )}
      <Toast toast={toast} />
    </View>
  );
}

/** Says the data is made up, and switches between the states. Only ever in a development build. */
function SampleSwitch() {
  return (
    <View style={styles.sample}>
      <Text type="footnote" color="tide">
        Sample, not yours
      </Text>
      <View style={styles.sampleButtons}>
        {sampleNames.map((name) => (
          <Button
            key={name}
            label={name.replace('-', ' ')}
            kind="secondary"
            size="small"
            onPress={() => router.setParams({ sample: name })}
          />
        ))}
        <Button label="mine" kind="secondary" size="small" onPress={() => router.setParams({ sample: undefined })} />
      </View>
    </View>
  );
}

/** The shapes of 9.6, where the real things will be. */
function LoadingHome({ top, height }: { top: number; height: number }) {
  return (
    <View style={{ paddingTop: top }}>
      <LoadingState>
        <View style={[styles.loadingGlobe, { height }]}>
          <LoadingShape width={height * 0.8} height={height * 0.8} radius={radius.capsule} />
        </View>
        <View style={styles.loadingCounts}>
          {[0, 1, 2, 3].map((count) => (
            <View key={count} style={styles.loadingCount}>
              <LoadingShape width={54} height={34} />
              <LoadingShape width={44} height={10} />
            </View>
          ))}
        </View>
      </LoadingState>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  failed: { paddingHorizontal: screenMargin },
  caption: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: screenMargin },
  under: { paddingTop: space.s24 },
  fill: { gap: size.stackGap, marginTop: space.s20, paddingHorizontal: screenMargin },
  footer: { marginTop: space.s24, textAlign: 'center', paddingHorizontal: screenMargin },
  bar: { position: 'absolute', top: 0, left: 0, right: 0, pointerEvents: 'box-none' },
  smallTitle: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: size.navButton,
    alignItems: 'center',
    justifyContent: 'center',
    pointerEvents: 'none',
  },
  dot: {
    position: 'absolute',
    top: bellDot.inset,
    right: bellDot.inset,
    width: bellDot.size,
    height: bellDot.size,
    borderRadius: radius.capsule,
    backgroundColor: colors.tide,
  },
  sample: { alignItems: 'center', gap: space.s8, marginTop: space.s16 },
  sampleButtons: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.s8 },
  loadingGlobe: { alignItems: 'center', justifyContent: 'center' },
  loadingCounts: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: screenMargin },
  loadingCount: { gap: space.s8 },
});
