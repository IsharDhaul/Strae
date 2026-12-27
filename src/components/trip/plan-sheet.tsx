// The plan over the map, which rests at three heights: low, half and full. It follows the finger and
// settles where a throw would carry it. At full height the list inside scrolls, and pulling down from
// the top of the list moves the sheet again.

import { useEffect, useEffectEvent, useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { GestureDetector, useNativeGesture, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { mediumTap } from '@/components/clip/haptics';
import { planSheet } from '@/components/trip/sizes';
import { colors } from '@/constants/colors';
import { floatShadow, radius, sheet, size, space } from '@/constants/layout';
import { springConfig, springs, timings } from '@/constants/motion';

export type Height = 'low' | 'half' | 'full';
const heights: Height[] = ['full', 'half', 'low'];
const spoken: Record<Height, string> = { full: 'Full plan', half: 'Half', low: 'Map' };

/** Before the header has been measured. */
const FIRST_HEADER = 150;

/** How far down the screen the sheet's top edge is at each height. */
export function usePlanTops(headerHeight = FIRST_HEADER) {
  const { height } = useWindowDimensions();
  const { top, bottom } = useSafeAreaInsets();
  const full = top + planSheet.fullTop;
  // At the largest text sizes the header is tall, and the heights must stay in order.
  const low = Math.max(full + space.s56, height - headerHeight - Math.max(bottom, space.s12));
  return { full, half: Math.min(height * planSheet.halfShare, low), low, screen: height };
}

type PlanSheetProps = {
  /** Always in sight, at every height */
  header: ReactNode;
  /** Below the screen's edge while the sheet is low */
  children: ReactNode;
  onRest: (height: Height) => void;
  onHeaderHeight: (height: number) => void;
};

export function PlanSheet({ header, children, onRest, onHeaderHeight }: PlanSheetProps) {
  const reducedMotion = useReducedMotion();
  const { bottom } = useSafeAreaInsets();
  const [headerHeight, setHeaderHeight] = useState(FIRST_HEADER);
  const [rest, setRest] = useState<Height>('half');
  const tops = usePlanTops(headerHeight);
  const { full, half, low } = tops;

  const top = useSharedValue(half);
  const startTop = useSharedValue(half);
  /** How much of the drag the list used before the sheet took over. */
  const usedByList = useSharedValue(0);
  const fromHeader = useSharedValue(false);
  const scrolled = useSharedValue(0);

  const settle = (next: Height) => {
    if (next !== rest) mediumTap();
    setRest(next);
    onRest(next);
  };
  const moveTo = (next: Height) => {
    top.set(
      reducedMotion
        ? withTiming(tops[next], { duration: timings.reducedMotionFade * 1000 })
        : withSpring(tops[next], springConfig(springs.sheet)),
    );
    settle(next);
  };

  // A turned-up text size or a longer header moves the resting places under it.
  const follow = useEffectEvent(() => top.set(tops[rest]));
  useEffect(() => follow(), [full, half, low]);

  const list = useNativeGesture();
  const pan = usePanGesture({
    // Lets taps through; only a real drag moves the sheet.
    activeOffsetY: [-space.s8, space.s8],
    simultaneousWith: list,
    onActivate: (event) => {
      'worklet';
      startTop.set(top.get());
      usedByList.set(0);
      fromHeader.set(event.y - event.translationY < headerHeight);
    },
    onUpdate: (event) => {
      'worklet';
      if (!fromHeader.get() && scrolled.get() > 0) {
        usedByList.set(event.translationY);
        return;
      }
      const next = startTop.get() + event.translationY - usedByList.get();
      // Past either end it gives a little, except at the top, where the list takes over.
      top.set(next < full ? full : next > low ? low + (next - low) * sheet.rubberBand : next);
    },
    onDeactivate: (event) => {
      'worklet';
      if (!fromHeader.get() && scrolled.get() > 0) return;
      const landing = top.get() + event.velocityY * planSheet.throwSeconds;
      let next: Height = 'full';
      if (Math.abs(half - landing) < Math.abs(full - landing)) next = 'half';
      if (Math.abs(low - landing) < Math.abs((next === 'half' ? half : full) - landing)) next = 'low';
      const to = next === 'full' ? full : next === 'half' ? half : low;
      top.set(withSpring(to, { ...springConfig(springs.sheet), velocity: event.velocityY }));
      scheduleOnRN(settle, next);
    },
  });

  const onScroll = useAnimatedScrollHandler((event) => scrolled.set(event.contentOffset.y));
  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: top.get() }] }));
  const step = (by: 1 | -1) => moveTo(heights[Math.min(2, Math.max(0, heights.indexOf(rest) + by))]);

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[styles.sheet, floatShadow, { height: tops.screen - full + planSheet.radius }, sheetStyle]}>
        <View
          onLayout={(event) => {
            setHeaderHeight(event.nativeEvent.layout.height);
            onHeaderHeight(event.nativeEvent.layout.height);
          }}
          style={styles.header}>
          <View
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel="Plan height"
            accessibilityValue={{ text: spoken[rest] }}
            accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
            onAccessibilityAction={({ nativeEvent }) => step(nativeEvent.actionName === 'increment' ? -1 : 1)}
            style={styles.handle}>
            <View style={styles.grabber} />
          </View>
          {header}
        </View>
        <GestureDetector gesture={list}>
          <Animated.ScrollView
            bounces={false}
            onScroll={onScroll}
            scrollEventThrottle={16}
            scrollEnabled={rest === 'full'}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: bottom + space.s24 + planSheet.radius }}
            style={styles.body}>
            {children}
          </Animated.ScrollView>
        </GestureDetector>
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  // Its foot hangs below the screen, so a springing sheet never shows a gap.
  sheet: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    borderTopLeftRadius: planSheet.radius,
    borderTopRightRadius: planSheet.radius,
    backgroundColor: colors.bg,
  },
  header: {
    paddingTop: planSheet.paddingTop,
  },
  handle: {
    position: 'absolute',
    top: 0,
    alignSelf: 'center',
    alignItems: 'center',
    width: size.touch * 2,
    height: planSheet.paddingTop,
  },
  grabber: {
    marginTop: sheet.grabber.top,
    width: sheet.grabber.width,
    height: sheet.grabber.height,
    borderRadius: radius.capsule,
    backgroundColor: colors.grabber,
  },
  body: {
    flex: 1,
  },
});
