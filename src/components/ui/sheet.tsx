// A floating sheet that rises over a dimmed screen and follows the finger.
// It closes when dragged down past a third, thrown down, or tapped outside.
// The parent owns `visible`; the sheet stays mounted until it has slid away.

import { impactAsync, ImpactFeedbackStyle } from 'expo-haptics';
import { X } from 'phosphor-react-native/src/icons/X';
import { useEffect, useState, type ReactNode } from 'react';
import { Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { Glass } from '@/components/ui/glass';
import { PressScale } from '@/components/ui/press-scale';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { radius, sheet, size, space } from '@/constants/layout';
import { springConfig, springs, timings } from '@/constants/motion';

export type SheetProps = {
  visible: boolean;
  onClose: () => void;
  /** The sheet has left the screen */
  onClosed?: () => void;
  title: string;
  /** For a tall sheet that is a page of its own, such as New trip. Every other sheet floats */
  edgeToEdge?: boolean;
  /** Takes the place of the title and the close button. `title` is then only read aloud */
  header?: ReactNode;
  /** Lets a photograph reach the edges. The content brings its own padding */
  flush?: boolean;
  /** Leaves the screen behind undimmed, for a sheet about something that has to stay in view */
  clear?: boolean;
  children: ReactNode;
};

function landed() {
  if (Platform.OS !== 'web') impactAsync(ImpactFeedbackStyle.Medium);
}

export function Sheet({ visible, onClosed, ...rest }: SheetProps) {
  const [mounted, setMounted] = useState(visible);
  if (visible && !mounted) setMounted(true);
  if (!mounted) return null;

  return (
    <Modal
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="none"
      onRequestClose={rest.onClose}>
      {/* A Modal is its own window, so gestures need their own root inside it. */}
      <GestureHandlerRootView style={styles.root}>
        <SheetSurface
          visible={visible}
          onClosed={() => {
            setMounted(false);
            onClosed?.();
          }}
          {...rest}
        />
      </GestureHandlerRootView>
    </Modal>
  );
}

function SheetSurface({
  visible,
  onClose,
  onClosed,
  title,
  edgeToEdge = false,
  header,
  flush = false,
  clear = false,
  children,
}: SheetProps & { onClosed: () => void }) {
  const reducedMotion = useReducedMotion();
  const [height, setHeight] = useState(0);
  // How far below its resting place the sheet is, from 0 to `travel`.
  const offset = useSharedValue(0);
  // 0 hidden, 1 shown. Only Reduce Motion fades; otherwise it flips once measured.
  const shown = useSharedValue(0);
  const throwSpeed = useSharedValue(0);
  const travel = height + (edgeToEdge ? 0 : size.sheetInset);
  const measured = height > 0;

  useEffect(() => {
    if (!measured) return;

    if (reducedMotion) {
      offset.set(0);
      shown.set(
        withTiming(visible ? 1 : 0, { duration: timings.reducedMotionFade * 1000 }, (finished) => {
          if (finished && !visible) scheduleOnRN(onClosed);
        }),
      );
      return;
    }

    if (visible) {
      if (shown.get() === 0) offset.set(travel);
      shown.set(1);
      offset.set(
        withSpring(0, springConfig(springs.sheet), (finished) => {
          if (finished) scheduleOnRN(landed);
        }),
      );
    } else {
      offset.set(
        withSpring(
          travel,
          { ...springConfig(springs.sheet), velocity: throwSpeed.get(), overshootClamping: true },
          (finished) => {
            if (finished) scheduleOnRN(onClosed);
          },
        ),
      );
    }
    // `travel` and `onClosed` are left out on purpose: content growing while the
    // sheet is open must not replay the opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, measured, reducedMotion]);

  const pan = usePanGesture({
    // Lets taps on rows through; only a real drag moves the sheet.
    activeOffsetY: [-space.s8, space.s8],
    onUpdate: (event) => {
      'worklet';
      const y = event.translationY;
      offset.set(y > 0 ? y : y * sheet.rubberBand);
    },
    onDeactivate: (event) => {
      'worklet';
      const past = event.translationY > travel * sheet.dismissShare;
      if (past || event.velocityY > sheet.dismissVelocity) {
        throwSpeed.set(event.velocityY);
        scheduleOnRN(onClose);
      } else {
        offset.set(withSpring(0, { ...springConfig(springs.sheet), velocity: event.velocityY }));
      }
    },
  });

  const sheetStyle = useAnimatedStyle(() => ({
    opacity: shown.get(),
    transform: [{ translateY: offset.get() }],
  }));
  const scrimStyle = useAnimatedStyle(() => ({
    opacity: shown.get() * interpolate(offset.get(), [0, travel], [1, 0], 'clamp'),
  }));

  return (
    <View style={styles.root}>
      <Animated.View style={[styles.scrim, clear && styles.clearScrim, scrimStyle]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close"
          onPress={onClose}
          style={styles.root}
        />
      </Animated.View>
      <GestureDetector gesture={pan}>
        <Animated.View
          accessibilityViewIsModal
          accessibilityLabel={header === undefined ? undefined : title}
          onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
          style={[styles.place, edgeToEdge && styles.edgePlace, sheetStyle]}>
          <Glass
            kind="raised"
            radius={edgeToEdge ? radius.screen : radius.floatingSheet}
            style={[styles.sheet, edgeToEdge && styles.edgeSheet, flush && styles.flushSheet]}>
            <View style={styles.grabber} />
            {header !== undefined ? header : (
              <View style={styles.header}>
                <Text type="title2" accessibilityRole="header" style={styles.title}>
                  {title}
                </Text>
                <PressScale
                  accessibilityLabel="Close"
                  hitSlop={(size.touch - sheet.close) / 2}
                  onPress={onClose}
                  style={styles.close}>
                  <X size={sheet.closeIcon} color={colors.ink2} weight="bold" />
                </PressScale>
              </View>
            )}
            {children}
          </Glass>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  scrim: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.scrim,
  },
  clearScrim: {
    backgroundColor: 'transparent',
  },
  place: {
    position: 'absolute',
    left: size.sheetInset,
    right: size.sheetInset,
    bottom: size.sheetInset,
  },
  // Its rounded foot hangs below the screen, so only the top corners show.
  edgePlace: {
    left: 0,
    right: 0,
    bottom: -radius.screen,
  },
  sheet: {
    paddingTop: sheet.paddingTop,
    paddingHorizontal: sheet.paddingX,
    paddingBottom: sheet.paddingBottom,
  },
  edgeSheet: {
    paddingBottom: sheet.paddingBottom + radius.screen,
  },
  flushSheet: {
    paddingTop: 0,
    paddingHorizontal: 0,
  },
  grabber: {
    position: 'absolute',
    top: sheet.grabber.top,
    zIndex: 1,
    alignSelf: 'center',
    width: sheet.grabber.width,
    height: sheet.grabber.height,
    borderRadius: radius.capsule,
    backgroundColor: colors.grabber,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: sheet.close,
    marginBottom: space.s12,
    paddingHorizontal: sheet.titleInset,
  },
  title: {
    flex: 1,
  },
  close: {
    width: sheet.close,
    height: sheet.close,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.capsule,
    backgroundColor: colors.fill,
  },
});
