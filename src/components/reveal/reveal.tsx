// The reveal (4.16 to 4.19, R38), laid over a trip's plan. The building screen goes to black, a short
// film runs the trip from place to place, and it fades away to leave the plan. A tap ends it at any
// point. With Reduce Motion nothing travels: the building screen cross-fades to the plan.

import { notificationAsync, NotificationFeedbackType } from 'expo-haptics';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { Building, BUILDING_MS } from '@/components/reveal/building';
import { FilmPlayer } from '@/components/reveal/film-player';
import { leadInFilm } from '@/components/reveal/lead-in-film';
import { colors } from '@/constants/colors';
import { timings } from '@/constants/motion';
import { daysOf } from '@/lib/dates';
import type { PlanCounts, Trip, TripLikes } from '@/lib/shapes';

/** A map that never loads must not keep the plan from anyone. */
const MAP_WAIT_MS = 6000;

type RevealProps = {
  /** The ID the screen was opened with, which is not always the trip's own: sample trips */
  tripId: string;
  /** Null while it loads */
  trip: Trip | null;
  /** What the plan's map keeps clear at the top and bottom. The film ends on that map's picture */
  planFrame: { top: number; bottom: number };
  getLikes: (tripId: string) => Promise<TripLikes>;
  /** The plan is about to show through */
  onEnding: () => void;
  /** Nothing of the reveal is left */
  onDone: () => void;
};

export function Reveal({ tripId, trip, planFrame, getLikes, onEnding, onDone }: RevealProps) {
  const reducedMotion = useReducedMotion();
  const opacity = useSharedValue(1);
  const isEnding = useRef(false);

  const finish = useCallback(() => {
    if (isEnding.current) return;
    isEnding.current = true;
    if (Platform.OS !== 'web') void notificationAsync(NotificationFeedbackType.Success);
    onEnding();
    const seconds = reducedMotion ? timings.reducedMotionFade : timings.slowFade;
    opacity.set(
      withTiming(0, { duration: seconds * 1000 }, (finished) => {
        if (finished) scheduleOnRN(onDone);
      }),
    );
  }, [onDone, onEnding, opacity, reducedMotion]);

  const style = useAnimatedStyle(() => ({ opacity: opacity.get() }));

  return (
    <Animated.View accessibilityViewIsModal style={[styles.over, style]}>
      {trip && <Stages tripId={tripId} trip={trip} planFrame={planFrame} getLikes={getLikes} onEnd={finish} />}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Skip to the plan"
        onPress={finish}
        style={StyleSheet.absoluteFill}
      />
    </Animated.View>
  );
}

type StagesProps = Pick<RevealProps, 'tripId' | 'planFrame' | 'getLikes'> & { trip: Trip; onEnd: () => void };

function Stages({ tripId, trip, planFrame, getLikes, onEnd }: StagesProps) {
  const reducedMotion = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const { top, bottom } = useSafeAreaInsets();
  const [counts, setCounts] = useState<PlanCounts | null>(null);
  const [hasWaited, setHasWaited] = useState(false);
  const [isMapReady, setIsMapReady] = useState(false);

  const { plan } = trip;
  const film = useMemo(
    () => (plan && !reducedMotion ? leadInFilm(plan, { width, height, top, bottom, plan: planFrame }) : null),
    // The plan's frame is two numbers in a new object each time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [plan, reducedMotion, width, height, top, bottom, planFrame.top, planFrame.bottom],
  );
  const isRolling = film !== null && hasWaited && isMapReady;

  const { startsOn, endsOn } = trip;
  useEffect(() => {
    let isCurrent = true;
    getLikes(tripId).then(
      ({ places, members }) => {
        if (!isCurrent) return;
        setCounts({
          likedClips: members.reduce((sum, { likedClips }) => sum + likedClips, 0),
          places: places.length,
          days: startsOn && endsOn ? daysOf(startsOn, endsOn).length : 0,
        });
      },
      // Without the counts there is nothing true to say, so the line stays empty.
      (error: unknown) => console.error(error),
    );
    return () => {
      isCurrent = false;
    };
  }, [tripId, startsOn, endsOn, getLikes]);

  useEffect(() => {
    const timer = setTimeout(() => setHasWaited(true), BUILDING_MS);
    return () => clearTimeout(timer);
  }, []);

  // Nothing to travel: a plan with no lines or stops, or Reduce Motion.
  useEffect(() => {
    if (hasWaited && !film) onEnd();
  }, [hasWaited, film, onEnd]);

  useEffect(() => {
    if (!hasWaited || isMapReady) return;
    const timer = setTimeout(onEnd, MAP_WAIT_MS);
    return () => clearTimeout(timer);
  }, [hasWaited, isMapReady, onEnd]);

  const ready = useCallback(() => setIsMapReady(true), []);
  const startsFrom = plan?.journey[0]?.from ?? trip.startsFrom;

  return (
    <View style={styles.fill}>
      {/* Under the building screen from the start, so the map has loaded by the time it shows. */}
      {film && (
        <FilmPlayer film={film} isRolling={isRolling} onReady={ready} onFailed={onEnd} onEnd={onEnd} />
      )}
      <FadeAway isGone={isRolling}>
        <Building
          destination={trip.destination}
          from={startsFrom.kind === 'city' ? startsFrom.city : null}
          dates={startsOn && endsOn ? { startsOn, endsOn } : null}
          counts={counts}
        />
      </FadeAway>
    </View>
  );
}

/** The globe goes down into the black the film opens on. */
function FadeAway({ isGone, children }: { isGone: boolean; children: React.ReactNode }) {
  const gone = useSharedValue(0);
  const [isLeft, setIsLeft] = useState(false);

  useEffect(() => {
    if (!isGone) return;
    gone.set(
      withTiming(1, { duration: timings.slowFade * 1000 }, (finished) => {
        if (finished) scheduleOnRN(setIsLeft, true);
      }),
    );
  }, [gone, isGone]);

  const style = useAnimatedStyle(() => ({ opacity: 1 - gone.get() }));

  if (isLeft) return null;
  return <Animated.View style={[styles.fill, style]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  over: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.bg,
  },
  fill: {
    ...StyleSheet.absoluteFill,
  },
});
