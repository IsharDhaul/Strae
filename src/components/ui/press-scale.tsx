import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { disabledOpacity, pressed as pressedLook } from '@/constants/layout';
import { springConfig, springs } from '@/constants/motion';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export type PressScaleProps = Omit<PressableProps, 'style' | 'onPressIn' | 'onPressOut'> & {
  style?: StyleProp<ViewStyle>;
};

/** Anything you press: it shrinks and dims while held, and fades when disabled. */
export function PressScale({ style, disabled, ...rest }: PressScaleProps) {
  const held = useSharedValue(0);
  const restingOpacity = disabled ? disabledOpacity : 1;

  const heldStyle = useAnimatedStyle(() => ({
    opacity: restingOpacity * (1 - held.get() * (1 - pressedLook.opacity)),
    transform: [{ scale: 1 - held.get() * (1 - pressedLook.scale) }],
  }));

  return (
    <AnimatedPressable
      accessibilityRole="button"
      disabled={disabled}
      onPressIn={() => held.set(withSpring(1, springConfig(springs.snappy)))}
      onPressOut={() => held.set(withSpring(0, springConfig(springs.snappy)))}
      style={[style, heldStyle]}
      {...rest}
    />
  );
}
