// The short message that drops in at the top, stays three seconds and leaves by itself.

import { Check } from 'phosphor-react-native/src/icons/Check';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeOut, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { clipLayout, toastSeconds } from '@/components/clip/clip-layout';
import { Glass } from '@/components/ui/glass';
import { PressScale } from '@/components/ui/press-scale';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { radius, screenMargin, size, space } from '@/constants/layout';
import { springConfig, springs, timings } from '@/constants/motion';

export type ToastMessage = {
  text: string;
  /** Something that worked gets a tick. */
  worked?: boolean;
  action?: { label: string; onPress: () => void };
};

type Shown = ToastMessage & { id: number };

export function useToast() {
  const [toast, setToast] = useState<Shown | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), toastSeconds * 1000);
    return () => clearTimeout(timer);
  }, [toast]);

  const showToast = useCallback(
    (message: ToastMessage) => setToast((last) => ({ ...message, id: (last?.id ?? 0) + 1 })),
    [],
  );
  return { toast, showToast };
}

export function Toast({ toast }: { toast: Shown | null }) {
  const { top } = useSafeAreaInsets();
  return (
    <View style={[styles.place, { top: top + space.s4 }]}>{toast && <ToastSurface key={toast.id} {...toast} />}</View>
  );
}

function ToastSurface({ text, worked = false, action }: ToastMessage) {
  const reducedMotion = useReducedMotion();
  const shown = useSharedValue(0);

  useEffect(() => {
    shown.set(withSpring(1, springConfig(springs.smooth)));
  }, [shown]);

  const style = useAnimatedStyle(() => ({
    opacity: shown.get(),
    transform: [{ translateY: reducedMotion ? 0 : (shown.get() - 1) * clipLayout.toastDrop }],
  }));

  return (
    // Two views, because the way in and the way out both change the opacity.
    <Animated.View exiting={FadeOut.duration(timings.fade * 1000)}>
      <Animated.View style={style}>
        <Glass kind="raised" accessibilityRole="alert" style={styles.toast}>
          {worked && (
            <View style={styles.tick}>
              <Check size={10} color={colors.bg} weight="bold" />
            </View>
          )}
          <Text type="subhead" style={styles.text}>
            {text}
          </Text>
          {action && (
            <PressScale accessibilityLabel={action.label} hitSlop={space.s12} onPress={action.onPress}>
              <Text type="subhead" color="ink2">
                {action.label}
              </Text>
            </PressScale>
          )}
        </Glass>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  place: {
    position: 'absolute',
    left: screenMargin,
    right: screenMargin,
    alignItems: 'center',
    pointerEvents: 'box-none',
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: size.stackGap,
    minHeight: clipLayout.toastHeight,
    paddingHorizontal: space.s16,
    paddingVertical: space.s8,
  },
  text: {
    flexShrink: 1,
  },
  tick: {
    width: space.s16,
    height: space.s16,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.capsule,
    backgroundColor: colors.ink,
  },
});
