import { router, useLocalSearchParams } from 'expo-router';
import { ChatCircle } from 'phosphor-react-native/src/icons/ChatCircle';
import { DotsThree } from 'phosphor-react-native/src/icons/DotsThree';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { shareLink } from '@/components/clip/share';
import { Toast, useToast } from '@/components/clip/toast';
import { boundsOf, pointsOf, type Point } from '@/components/map/route-line';
import { TripMap } from '@/components/map/trip-map';
import type { MapPin } from '@/components/map/trip-map-types';
import { Reveal } from '@/components/reveal/reveal';
import { walkedDay } from '@/components/reveal/scenes';
import { DayPlan } from '@/components/trip/day-plan';
import { useLeaveTrip } from '@/components/trip/leave-trip';
import { MoveSheet } from '@/components/trip/move-sheet';
import { PeopleSheet } from '@/components/trip/people-sheet';
import { DayTabs, PlanTitle } from '@/components/trip/plan-header';
import { PlanShapes } from '@/components/trip/plan-shapes';
import { PlanSheet, usePlanTops, type Height } from '@/components/trip/plan-sheet';
import { badgeOffset } from '@/components/trip/sizes';
import { StopSheet } from '@/components/trip/stop-sheet';
import { TripMenu, type MenuChoice } from '@/components/trip/trip-menu';
import { cityArea, keepOnPhone, useTrip } from '@/components/trip/use-trip';
import { savedWhen } from '@/components/trip/words';
import { toDataError, whatHappened } from '@/components/trips/use-load';
import { counted } from '@/components/trips/words';
import { Button } from '@/components/ui/button';
import { NavButton } from '@/components/ui/nav-button';
import { FailedState, OfflineNotice } from '@/components/ui/states';
import { Text } from '@/components/ui/text';
import { BackButton, TopBar } from '@/components/ui/top-bar';
import { colors } from '@/constants/colors';
import { dock, radius, screenMargin, size, space } from '@/constants/layout';
import { springConfig, springs } from '@/constants/motion';
import { today } from '@/lib/dates';
import type { ClockTime, Day, Stop, Trip } from '@/lib/shapes';

type OpenSheet = { kind: 'people' } | { kind: 'stop' | 'move'; stop: Stop; day: Day };

/** A trip: its plan over a real map (4.4 to 4.9, 9.7 to 9.9, 11.10 and 11.11). */
export default function TripScreen() {
  // `reveal` plays the reveal over the plan (R38). Only a sample trip has a plan to reveal until
  // the planner exists (C8): strae://trips/sample?reveal=1.
  const { trip: tripId, reveal, asked } = useLocalSearchParams<{ trip: string; reveal?: string; asked?: string }>();
  const { top } = useSafeAreaInsets();
  const { toast, showToast } = useToast();
  const { source, trip: loaded, myId, error, saved, reload } = useTrip(tripId);
  const [isShowingSaved, setIsShowingSaved] = useState(false);
  const [pickedDay, setPickedDay] = useState<Day | null>(null);
  const [height, setHeight] = useState<Height>('half');
  const [headerHeight, setHeaderHeight] = useState<number>();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  // The sheet stays mounted until it has slid away, and `then` waits for that: iOS can't open one
  // sheet while another is leaving.
  const [sheet, setSheet] = useState<OpenSheet | null>(null);
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [then, setThen] = useState<(() => void) | null>(null);
  const tops = usePlanTops(headerHeight);
  const reducedMotion = useReducedMotion();
  // How far below its place the plan sheet is, as a share of the screen. It comes up as a reveal ends.
  const sheetBelow = useSharedValue(reveal ? 1 : 0);
  const isSaved = loaded === null && isShowingSaved && saved !== null;
  const trip = loaded ?? (isSaved ? saved.trip : null);
  // A trip with no plan, or one that didn't load, has nothing to reveal and shows as usual.
  const isRevealing = !!reveal && !error && loaded?.plan !== null;
  const sheetRise = useAnimatedStyle(() => ({
    transform: [{ translateY: isRevealing ? sheetBelow.get() * tops.screen : 0 }],
  }));
  const leaving = useLeaveTrip({ tripId, trip: loaded, myId, source, showToast });

  // Someone pressed "Build the plan", and nothing can build one until the planner exists (C8). The
  // trip is there with no plan, so it says why, once.
  const hasNoPlan = loaded !== null && loaded.plan === null;
  useEffect(() => {
    if (asked !== 'plan' || !hasNoPlan) return;
    showToast({ text: 'Strae can’t build plans yet. Add places here for now.' });
    router.setParams({ asked: undefined });
  }, [asked, hasNoPlan, showToast]);

  const days = trip?.plan?.days ?? [];

  const endReveal = useCallback(() => {
    // The plan opens on the day the reveal just walked.
    const walked = trip?.plan && walkedDay(trip.plan);
    if (walked) setPickedDay(walked.day);
    sheetBelow.set(reducedMotion ? 0 : withSpring(0, springConfig(springs.sheet)));
  }, [trip, reducedMotion, sheetBelow]);
  const closeReveal = useCallback(() => router.setParams({ reveal: undefined }), []);
  // The same room the map below keeps clear, so the reveal can end on that map's picture.
  const mapPadding = { top: top + size.navButton + space.s24, bottom: tops.screen - tops.low + space.s24 };
  const day =
    days.find((other) => other.day === pickedDay) ??
    days.find((other) => other.day === today()) ??
    days.find(({ stops }) => stops.length > 0) ??
    days.at(0);
  const { pins, routes, bounds } = useMemo(
    () => (trip ? drawDay(trip, day?.stops ?? [], source.hiddenPins(tripId)) : nothingDrawn),
    [trip, day, source, tripId],
  );

  const show = (next: OpenSheet) => {
    setSheet(next);
    setIsSheetOpen(true);
  };
  const closeThen = (run: () => void) => {
    setThen(() => run);
    setIsSheetOpen(false);
  };
  const onSheetClosed = () => {
    setSheet(null);
    setThen(null);
    then?.();
  };

  const openChat = () => router.push({ pathname: '/trips/[trip]/chat', params: { trip: tripId } });
  const addPlace = () => router.push({ pathname: '/trips/[trip]/chat', params: { trip: tripId, add: '1' } });
  const invite = () => void shareLink(source.createInvite(tripId), showToast);

  const saveOffline = async () => {
    if (!loaded || !myId) return;
    if (source.isSample) {
      showToast({ text: 'A sample trip isn’t saved' });
      return;
    }
    showToast({ text: `Saving ${loaded.name}` });
    try {
      await source.updateMySettings(tripId, { keepOffline: true });
      const { hasMap } = await keepOnPhone(loaded, myId);
      showToast(
        hasMap
          ? { text: `${loaded.name} is saved on this iPhone`, worked: true }
          : { text: 'The plan is saved. The map didn’t download' },
      );
    } catch (failure) {
      showToast({ text: whatHappened(toDataError(failure), 'It isn’t saved yet.') });
    }
  };

  const choose = (choice: MenuChoice) => {
    // The saved copy can't be changed. Only a trip that loaded can.
    if (!loaded) {
      showToast({ text: error ? 'That needs a connection' : 'The trip is still loading' });
      return;
    }
    switch (choice) {
      case 'people':
        return show({ kind: 'people' });
      case 'settings':
        return router.push({ pathname: '/trips/[trip]/settings', params: { trip: tripId } });
      case 'offline':
        return void saveOffline();
      case 'invite':
        return invite();
      case 'leave':
        return leaving.leave();
    }
  };

  const move = async (stop: Stop, toDay: Day, startsAt: ClockTime) => {
    await source.moveStop(tripId, stop.id, toDay, startsAt);
    await reload();
    setPickedDay(toDay);
    closeThen(() => showToast({ text: 'Moved. No vote needed', worked: true }));
  };

  const remove = async (stop: Stop) => {
    try {
      const change = await source.removeStop(tripId, stop.id);
      showToast({ text: change.kind === 'vote' ? 'Vote started: remove this stop' : 'Stop removed', worked: true });
      await reload();
    } catch (failure) {
      const { reason } = toDataError(failure);
      // Until the planner exists (C8), a trip with only you on it answers "failed".
      showToast({
        text: reason === 'failed' ? 'Removing stops isn’t ready yet' : whatHappened(toDataError(failure), 'The stop is still in the plan.'),
      });
    }
  };

  const openVotes = trip?.openVotes ?? 0;

  return (
    <View style={styles.screen}>
      {trip && (
        <TripMap
          pins={pins}
          routes={routes}
          bounds={bounds}
          padding={mapPadding}
          creditsBottom={tops.screen - (height === 'low' ? tops.low : tops.half)}
          onPressPin={(id) => {
            const stop = day?.stops.find((other) => other.id === id);
            if (day && stop) show({ kind: 'stop', stop, day: day.day });
          }}
        />
      )}

      <View style={styles.bar}>
        <TopBar
          left={<BackButton />}
          right={
            <View style={styles.buttons}>
              <View>
                <NavButton
                  label={openVotes > 0 ? `Chat, ${counted(openVotes, 'vote')} open` : 'Chat'}
                  icon={<ChatCircle size={size.icon} color={colors.ink} />}
                  onPress={openChat}
                />
                {openVotes > 0 && (
                  <View style={styles.badge}>
                    <Text type="badge" color="white" allowFontScaling={false}>
                      {openVotes}
                    </Text>
                  </View>
                )}
              </View>
              <NavButton
                label="More"
                icon={<DotsThree size={size.icon} color={colors.ink} weight="bold" />}
                onPress={() => setIsMenuOpen(true)}
              />
            </View>
          }
        />
      </View>

      <Animated.View style={[StyleSheet.absoluteFill, styles.sheetHolder, sheetRise]}>
      <PlanSheet
        onRest={setHeight}
        onHeaderHeight={setHeaderHeight}
        header={
          trip && (
            <>
              {isSaved && (
                <View style={styles.offline}>
                  <OfflineNotice message={`Offline. Showing the plan saved ${savedWhen(saved.savedAt)}`} />
                </View>
              )}
              <PlanTitle trip={trip} onPeople={() => choose('people')} />
              {day && <DayTabs days={days.map((other) => other.day)} selected={day.day} onSelect={setPickedDay} />}
            </>
          )
        }>
        {!trip && !error && <PlanShapes />}
        {!trip && error && (
          <View style={styles.failed}>
            <FailedState
              title={saved ? `${saved.trip.name} didn’t load` : 'This trip didn’t load'}
              message={whatHappened(
                error,
                saved
                  ? `Your plan is safe on this iPhone, as it was ${savedWhen(saved.savedAt)}.`
                  : 'The trip is safe, and nothing in it has changed.',
              )}
              onRetry={() => void reload()}
              secondAction={saved ? { label: 'Open the saved copy', onPress: () => setIsShowingSaved(true) } : undefined}
            />
          </View>
        )}
        {trip && day && (
          <DayPlan day={day} onStop={(stop) => show({ kind: 'stop', stop, day: day.day })} onAddPlace={addPlace} />
        )}
        {trip && !day && <NoPlan trip={trip} onAddPlace={addPlace} />}
      </PlanSheet>
      </Animated.View>

      {isMenuOpen && <TripMenu onClosed={() => setIsMenuOpen(false)} onChoose={choose} />}
      {trip && sheet?.kind === 'people' && (
        <PeopleSheet
          visible={isSheetOpen}
          tripId={tripId}
          trip={trip}
          myId={myId}
          source={source}
          onClose={() => setIsSheetOpen(false)}
          onClosed={onSheetClosed}
          onInvite={() => closeThen(invite)}
        />
      )}
      {sheet?.kind === 'stop' && (
        <StopSheet
          visible={isSheetOpen}
          stop={sheet.stop}
          day={sheet.day}
          myId={myId}
          canChange={loaded !== null}
          onClose={() => setIsSheetOpen(false)}
          onClosed={onSheetClosed}
          onMove={() => closeThen(() => show({ ...sheet, kind: 'move' }))}
          onWatch={(clipId) =>
            closeThen(() =>
              router.push({
                pathname: '/trips/[trip]/clip',
                params: { trip: tripId, place: sheet.stop.place?.id ?? '', clip: clipId },
              }),
            )
          }
          onRemove={() => closeThen(() => void remove(sheet.stop))}
        />
      )}
      {sheet?.kind === 'move' && (
        <MoveSheet
          visible={isSheetOpen}
          stop={sheet.stop}
          day={sheet.day}
          days={days.map((other) => other.day)}
          onClose={() => setIsSheetOpen(false)}
          onClosed={onSheetClosed}
          onMove={(toDay, startsAt) => move(sheet.stop, toDay, startsAt)}
        />
      )}
      {leaving.sheet}
      <Toast toast={toast} />
      {isRevealing && (
        <Reveal
          tripId={tripId}
          trip={loaded}
          planFrame={mapPadding}
          getLikes={source.getLikes}
          onEnding={endReveal}
          onDone={closeReveal}
        />
      )}
    </View>
  );
}

const nothingDrawn = { pins: [], routes: [], bounds: { ne: [0, 0] as Point, sw: [0, 0] as Point } };

function drawDay(trip: Trip, stops: Stop[], hiddenPins: Record<string, Point>) {
  const pins = stops.flatMap(({ id, place }, index): MapPin[] => {
    const number = index + 1;
    if (place) return [{ id, number, label: `Stop ${number}, ${place.name}`, at: [place.longitude, place.latitude], isHidden: false }];
    const at = hiddenPins[id];
    return at ? [{ id, number, label: `Stop ${number}, This place is 18+`, at, isHidden: true }] : [];
  });
  // The line stops at the last stop with a name, so it never leads to one that is 18+.
  const routes = stops.flatMap(({ place, travel }, index) =>
    place && stops[index - 1]?.place && travel?.routeLine ? [pointsOf(travel.routeLine)] : [],
  );
  return { pins, routes, bounds: boundsOf(pins.map(({ at }) => at)) ?? cityArea(trip) };
}

/** The mock doesn't draw a trip before its plan. This is the shared empty state's words and button. */
function NoPlan({ trip, onAddPlace }: { trip: Trip; onAddPlace: () => void }) {
  const waiting =
    trip.ideaCount > 0
      ? `${counted(trip.ideaCount, 'place is', 'places are')} waiting to be planned.`
      : 'Add the first place, and it shows up here.';
  return (
    <View style={styles.failed}>
      <Text type="title1" accessibilityRole="header">
        No plan yet
      </Text>
      <Text color="ink2" style={styles.waiting}>
        {waiting}
      </Text>
      <Button label="Add a place" onPress={onAddPlace} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  sheetHolder: {
    pointerEvents: 'box-none',
  },
  bar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    pointerEvents: 'box-none',
  },
  buttons: {
    flexDirection: 'row',
    gap: space.s8,
  },
  badge: {
    position: 'absolute',
    top: badgeOffset,
    right: badgeOffset,
    minWidth: dock.badge,
    height: dock.badge,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.s4,
    borderRadius: radius.capsule,
    backgroundColor: colors.badge,
    pointerEvents: 'none',
  },
  offline: {
    paddingHorizontal: space.s16,
    paddingBottom: space.s12,
  },
  waiting: {
    marginTop: space.s12,
    marginBottom: space.s20,
  },
  failed: {
    paddingTop: space.s32,
    paddingHorizontal: screenMargin + space.s8,
  },
});
