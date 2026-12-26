// One clip filling the screen, with who made it and where it is at the bottom left and the actions on
// the right. Hold to pause, double tap to like.

import { Heart } from 'phosphor-react-native/src/icons/Heart';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, useLongPressGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { ActionRail } from '@/components/clip/action-rail';
import { clipLayout } from '@/components/clip/clip-layout';
import { ClipVideo } from '@/components/clip/clip-video';
import { ClipWords } from '@/components/clip/clip-words';
import { Shade } from '@/components/clip/shade';
import { colors } from '@/constants/colors';
import { radius, space } from '@/constants/layout';
import { springConfig, springs, timings } from '@/constants/motion';
import type { Clip, WatchEvent } from '@/lib/shapes';

export type ClipActions = {
  onLike: (clip: Clip, isLiked: boolean) => void;
  onPlaces: (clip: Clip) => void;
  onShare: (clip: Clip) => void;
  onMore: (clip: Clip) => void;
  onAddToTrip: (clip: Clip) => void;
  onFollow: (clip: Clip) => void;
  onCredits: (clip: Clip) => void;
  onWatched: (watch: WatchEvent) => void;
};

type ClipPageProps = {
  clip: Clip;
  height: number;
  /** Space at the bottom that the dock or the phone's own bar takes */
  bottomSpace: number;
  isNear: boolean;
  isCurrent: boolean;
  isPaused: boolean;
  actions: ClipActions;
};

type Tap = { id: number; x: number; y: number };

export function ClipPage({ clip, height, bottomSpace, isNear, isCurrent, isPaused, actions }: ClipPageProps) {
  const progress = useSharedValue(0);
  const [held, setHeld] = useState(false);
  const [tap, setTap] = useState<Tap | null>(null);
  const [captionOpen, setCaptionOpen] = useState(false);

  const likeAt = (x: number, y: number) => {
    setTap((last) => ({ id: (last?.id ?? 0) + 1, x, y }));
    // A double tap only ever likes. The heart on the right also takes it back.
    actions.onLike(clip, true);
  };

  const doubleTap = useTapGesture({
    numberOfTaps: 2,
    maxDelay: 250,
    onActivate: (event) => {
      'worklet';
      scheduleOnRN(likeAt, event.x, event.y);
    },
  });
  const hold = useLongPressGesture({
    minDuration: 250,
    onActivate: () => {
      'worklet';
      scheduleOnRN(setHeld, true);
    },
    onFinalize: () => {
      'worklet';
      scheduleOnRN(setHeld, false);
    },
  });
  const gestures = useSimultaneousGestures(doubleTap, hold);

  const progressStyle = useAnimatedStyle(() => ({ width: `${progress.get() * 100}%` }));

  return (
    <View style={[styles.page, { height }]}>
      <GestureDetector gesture={gestures}>
        <View style={StyleSheet.absoluteFill}>
          <ClipVideo
            clip={clip}
            isNear={isNear}
            isCurrent={isCurrent}
            isPaused={isPaused || held}
            progress={progress}
            onWatched={actions.onWatched}
          />
        </View>
      </GestureDetector>

      <Shade edge="top" height={clipLayout.topShade} strength={0.45} />
      <Shade edge="bottom" height={height * (captionOpen ? 0.62 : 0.5)} strength={captionOpen ? 0.9 : 0.75} />
      {tap && <LandingHeart key={tap.id} x={tap.x} y={tap.y} />}

      <View style={[styles.overlay, { bottom: bottomSpace + clipLayout.aboveDock }]}>
        <View style={styles.content}>
          <ClipWords clip={clip} actions={actions} isOpen={captionOpen} onToggle={() => setCaptionOpen(!captionOpen)} />
          <ActionRail clip={clip} actions={actions} />
        </View>
        <View style={styles.track}>
          <Animated.View style={[styles.played, progressStyle]} />
        </View>
      </View>
    </View>
  );
}

/** Lands a little too big where the finger was, settles, and fades. */
function LandingHeart({ x, y }: { x: number; y: number }) {
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(reducedMotion ? 1 : 0.6);
  const opacity = useSharedValue(1);

  useEffect(() => {
    if (!reducedMotion) {
      scale.set(
        withSequence(
          withTiming(1.15, { duration: timings.fade * 1000 }),
          withSpring(1, springConfig(springs.lively)),
        ),
      );
    }
    opacity.set(withDelay(springs.lively.duration * 1000, withTiming(0, { duration: timings.slowFade * 1000 })));
  }, [opacity, reducedMotion, scale]);

  const style = useAnimatedStyle(() => ({ opacity: opacity.get(), transform: [{ scale: scale.get() }] }));
  return (
    <Animated.View
      style={[styles.landing, { left: x - clipLayout.heart / 2, top: y - clipLayout.heart / 2 }, style]}>
      <Heart size={clipLayout.heart} color={colors.white} weight="fill" />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  page: {
    width: '100%',
    overflow: 'hidden',
  },
  overlay: {
    position: 'absolute',
    left: clipLayout.margin,
    right: clipLayout.margin,
    pointerEvents: 'box-none',
  },
  content: {
    pointerEvents: 'box-none',
  },
  track: {
    height: clipLayout.progress,
    marginTop: space.s8,
    overflow: 'hidden',
    borderRadius: radius.capsule,
    backgroundColor: colors.glassEdge,
  },
  played: {
    height: '100%',
    borderRadius: radius.capsule,
    backgroundColor: colors.ink2,
  },
  landing: {
    position: 'absolute',
    pointerEvents: 'none',
  },
});
