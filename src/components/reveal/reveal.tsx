// The reveal (4.16 to 4.19, R38), laid over a trip's plan. It builds, travels each journey and then
// one day, and fades away to leave the plan. A tap ends it at any point. With Reduce Motion nothing
// travels: the building screen cross-fades to the plan.

import { notificationAsync, NotificationFeedbackType, selectionAsync } from 'expo-haptics';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { Building, BUILDING_MS } from '@/components/reveal/building';
import { RevealCard } from '@/components/reveal/card';
import { RevealMap } from '@/components/reveal/reveal-map';
import { scenesOf, type Scene } from '@/components/reveal/scenes';
import { colors } from '@/constants/colors';
import { screenMargin, space } from '@/constants/layout';
import { springs, timings } from '@/constants/motion';
import { daysOf } from '@/lib/dates';
import type { PlanCounts, Trip, TripLikes } from '@/lib/shapes';

/** The map zooms between legs, a journey draws in 2.2 s and a walk between stops in 1.2 s. */
const ZOOM_MS = springs.globe.duration * 1000;
const JOURNEY_MS = 2200;
const HOP_MS = 1200;
const HOLD_MS = 600;
/** A map that never loads must not keep the plan from anyone. */
const MAP_WAIT_MS = 6000;

type RevealProps = {
  /** The ID the screen was opened with, which is not always the trip's own: sample trips */
  tripId: string;
  /** Null while it loads */
  trip: Trip | null;
  myId: string | null;
  getLikes: (tripId: string) => Promise<TripLikes>;
  /** The plan is about to show through */
  onEnding: () => void;
  /** Nothing of the reveal is left */
  onDone: () => void;
};

export function Reveal({ tripId, trip, myId, getLikes, onEnding, onDone }: RevealProps) {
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
      {trip && <Stages tripId={tripId} trip={trip} myId={myId} getLikes={getLikes} onEnd={finish} />}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Skip to the plan"
        onPress={finish}
        style={StyleSheet.absoluteFill}
      />
    </Animated.View>
  );
}

type Stage = 'zoom' | 'move' | 'hold';

type StagesProps = Pick<RevealProps, 'tripId' | 'myId' | 'getLikes'> & { trip: Trip; onEnd: () => void };

function Stages({ tripId, trip, myId, getLikes, onEnd }: StagesProps) {
  const reducedMotion = useReducedMotion();
  const { bottom } = useSafeAreaInsets();
  const scenes = useMemo(() => (trip.plan ? scenesOf(trip.plan) : []), [trip.plan]);
  const [counts, setCounts] = useState<PlanCounts | null>(null);
  const [hasWaited, setHasWaited] = useState(false);
  const [isMapReady, setIsMapReady] = useState(false);
  const [at, setAt] = useState<{ scene: number; hop: number; stage: Stage }>({ scene: 0, hop: 0, stage: 'zoom' });

  const hasMap = !reducedMotion && scenes.length > 0;
  const isTravelling = hasMap && hasWaited && isMapReady;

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
    if (hasWaited && !hasMap) onEnd();
  }, [hasWaited, hasMap, onEnd]);

  useEffect(() => {
    if (!hasWaited || isMapReady) return;
    const timer = setTimeout(onEnd, MAP_WAIT_MS);
    return () => clearTimeout(timer);
  }, [hasWaited, isMapReady, onEnd]);

  const scene: Scene | undefined = scenes[at.scene];
  const drawMs = !scene?.hops[at.hop]?.line ? 0 : scene.hops[at.hop].card.kind === 'journey' ? JOURNEY_MS : HOP_MS;

  useEffect(() => {
    if (!isTravelling || !scene) return;
    const { hop, stage } = at;
    const wait = stage === 'zoom' ? ZOOM_MS : stage === 'move' ? drawMs : HOLD_MS;
    const timer = setTimeout(() => {
      if (stage === 'zoom') setAt({ ...at, stage: 'move' });
      else if (stage === 'move') {
        if (scene.hops[hop].card.kind === 'stop' && Platform.OS !== 'web') void selectionAsync();
        setAt({ ...at, stage: 'hold' });
      } else if (hop + 1 < scene.hops.length) setAt({ ...at, hop: hop + 1, stage: 'move' });
      else if (at.scene + 1 < scenes.length) setAt({ scene: at.scene + 1, hop: 0, stage: 'zoom' });
      else onEnd();
    }, wait);
    return () => clearTimeout(timer);
  }, [isTravelling, at, scene, scenes.length, drawMs, onEnd]);

  const ready = useCallback(() => setIsMapReady(true), []);

  // A stop's card waits for the traveller to reach it. A journey's is there from the start.
  const cardHop = at.stage === 'hold' || scene?.hops[at.hop]?.card.kind === 'journey' ? at.hop : at.hop - 1;
  const card = scene && (cardHop < 0 ? scene.opening : scene.hops[cardHop].card);

  const startsFrom = trip.plan?.journey[0]?.from ?? trip.startsFrom;

  return (
    <View style={styles.fill}>
      {/* Under the building screen from the start, so it has loaded by the time it shows. */}
      {hasMap && scene && (
        <RevealMap
          scene={scene}
          hop={at.hop}
          drawMs={isTravelling && at.stage !== 'zoom' ? drawMs : 0}
          hasArrived={at.stage === 'hold'}
          onReady={ready}
          onFailed={onEnd}
        />
      )}
      {isTravelling && card && (
        <View style={[styles.card, { bottom: bottom + space.s8 }]}>
          <RevealCard key={`${at.scene} ${cardHop}`} card={card} />
        </View>
      )}
      <CrossZoom isGone={isTravelling}>
        <Building
          destination={trip.destination}
          from={startsFrom.kind === 'city' ? startsFrom.city : null}
          myId={myId}
          counts={counts}
        />
      </CrossZoom>
    </View>
  );
}

/** The globe grows as it gives way to the map: 0.9 s, no bounce. */
function CrossZoom({ isGone, children }: { isGone: boolean; children: React.ReactNode }) {
  const gone = useSharedValue(0);
  const [isLeft, setIsLeft] = useState(false);

  useEffect(() => {
    if (!isGone) return;
    gone.set(
      withTiming(1, { duration: ZOOM_MS }, (finished) => {
        if (finished) scheduleOnRN(setIsLeft, true);
      }),
    );
  }, [gone, isGone]);

  const style = useAnimatedStyle(() => ({ opacity: 1 - gone.get(), transform: [{ scale: 1 + gone.get() * 0.6 }] }));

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
  card: {
    position: 'absolute',
    left: screenMargin,
    right: screenMargin,
  },
});
