// The menu under the three dots (4.8). It grows out of the button that opened it.

import { ArrowCircleDown } from 'phosphor-react-native/src/icons/ArrowCircleDown';
import { Export } from 'phosphor-react-native/src/icons/Export';
import { GearSix } from 'phosphor-react-native/src/icons/GearSix';
import { SignOut } from 'phosphor-react-native/src/icons/SignOut';
import { Users } from 'phosphor-react-native/src/icons/Users';
import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { menu } from '@/components/trip/sizes';
import { Glass } from '@/components/ui/glass';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { navMargin, size, space } from '@/constants/layout';
import { springConfig, springs, timings } from '@/constants/motion';

export type MenuChoice = 'people' | 'settings' | 'offline' | 'invite' | 'leave';

const items = [
  { choice: 'people', label: 'People', Icon: Users },
  { choice: 'settings', label: 'Trip settings', Icon: GearSix },
  { choice: 'offline', label: 'Save for offline', Icon: ArrowCircleDown },
  { choice: 'invite', label: 'Share invite link', Icon: Export },
  { choice: 'leave', label: 'Leave trip', Icon: SignOut },
] as const satisfies { choice: MenuChoice; label: string; Icon: typeof Users }[];

type TripMenuProps = {
  onClosed: () => void;
  /** Runs once the menu has gone, because iOS can't open a sheet while another window is leaving */
  onChoose: (choice: MenuChoice) => void;
};

export function TripMenu({ onClosed, onChoose }: TripMenuProps) {
  const { top } = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const [isLeaving, setIsLeaving] = useState(false);
  const shown = useSharedValue(0);

  useEffect(() => {
    shown.set(withSpring(1, springConfig(springs.snappy)));
  }, [shown]);

  const leave = (choice: MenuChoice | null) => {
    if (isLeaving) return;
    setIsLeaving(true);
    const done = () => {
      onClosed();
      if (choice) onChoose(choice);
    };
    shown.set(withTiming(0, { duration: timings.fade * 1000 }, () => scheduleOnRN(done)));
  };

  const style = useAnimatedStyle(() => ({
    opacity: shown.get(),
    transform: [{ scale: reducedMotion ? 1 : 0.6 + shown.get() * 0.4 }],
  }));

  return (
    <Modal transparent statusBarTranslucent navigationBarTranslucent animationType="none" onRequestClose={() => leave(null)}>
      <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => leave(null)} style={StyleSheet.absoluteFill} />
      <Animated.View accessibilityViewIsModal style={[styles.place, { top: top + size.navButton + space.s8 }, style]}>
        <Glass kind="raised" radius={menu.radius} style={styles.menu}>
          {items.map(({ choice, label, Icon }, index) => (
            <Pressable
              key={choice}
              accessibilityRole="menuitem"
              onPress={() => leave(choice)}
              style={({ pressed }) => [styles.item, index > 0 && styles.line, pressed && styles.pressed]}>
              <Text color={choice === 'leave' ? 'red' : 'ink'} style={styles.label}>
                {label}
              </Text>
              <View>
                <Icon size={size.iconSmall} color={choice === 'leave' ? colors.red : colors.ink2} />
              </View>
            </Pressable>
          ))}
        </Glass>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  place: {
    position: 'absolute',
    right: navMargin,
    transformOrigin: 'top right',
  },
  menu: {
    minWidth: menu.width,
    paddingVertical: menu.paddingY,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s12,
    minHeight: menu.row,
    paddingHorizontal: menu.padding,
  },
  line: {
    borderTopWidth: size.hairline,
    borderTopColor: colors.line,
  },
  pressed: {
    backgroundColor: colors.plate,
  },
  label: {
    flex: 1,
  },
});
