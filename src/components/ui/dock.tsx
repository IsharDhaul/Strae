// The floating dock: Home, Search, plus, Trips, Reels. Plus is an action and
// not a place, so it has no route, is never selected and only calls `onPlus`.

import { selectionAsync } from 'expo-haptics';
import { TabTrigger } from 'expo-router/ui';
import { House } from 'phosphor-react-native/src/icons/House';
import { MagnifyingGlass } from 'phosphor-react-native/src/icons/MagnifyingGlass';
import { Play } from 'phosphor-react-native/src/icons/Play';
import { Plus } from 'phosphor-react-native/src/icons/Plus';
import { SuitcaseRolling } from 'phosphor-react-native/src/icons/SuitcaseRolling';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { Glass } from '@/components/ui/glass';
import { PressScale } from '@/components/ui/press-scale';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { dock, radius, size } from '@/constants/layout';
import { springConfig, springs } from '@/constants/motion';

export const dockTabs = [
  { name: 'home', label: 'Home', href: '/home', Icon: House },
  { name: 'search', label: 'Search', href: '/search', Icon: MagnifyingGlass },
  { name: 'trips', label: 'Trips', href: '/trips', Icon: SuitcaseRolling },
  { name: 'reels', label: 'Reels', href: '/reels', Icon: Play },
] as const;

export type DockTabName = (typeof dockTabs)[number]['name'];

type DockProps = {
  selected: DockTabName;
  onPlus: () => void;
  /** Only ever open votes, never unread messages */
  openVotes: number;
};

/** The dock does not grow with the phone's text size, like the system tab bar. */
const fixedText = { allowFontScaling: false } as const;

export function Dock({ selected, onPlus, openVotes }: DockProps) {
  const [width, setWidth] = useState(0);
  const tabWidth = (width - dock.paddingX * 2 - dock.plus - dock.gap * 6) / 4;

  // Where each tab starts. The gap for plus sits between the second and third.
  const step = tabWidth + dock.gap;
  const plusSpace = dock.plus + dock.gap * 3;
  const starts = [0, step, step + tabWidth + plusSpace, step * 2 + tabWidth + plusSpace];

  const selectedIndex = dockTabs.findIndex((tab) => tab.name === selected);
  const position = useSharedValue(selectedIndex);

  useEffect(() => {
    position.set(withSpring(selectedIndex, springConfig(springs.snappy)));
  }, [position, selectedIndex]);

  const plateStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: interpolate(position.get(), [0, 1, 2, 3], starts) }],
  }));

  const overClip = selected === 'reels';
  const ink = overClip ? colors.white : colors.ink;

  const renderTab = ({ name, label, Icon }: (typeof dockTabs)[number]) => {
    const isSelected = name === selected;
    const votes = name === 'trips' ? openVotes : 0;
    return (
      <TabTrigger
        key={name}
        name={name}
        accessibilityRole="tab"
        accessibilityLabel={votes > 0 ? `${label}, ${votes} open votes` : label}
        aria-selected={isSelected}
        onPress={() => {
          if (!isSelected && Platform.OS !== 'web') selectionAsync();
        }}
        style={styles.tab}>
        <View>
          <Icon
            size={size.dockIcon}
            color={isSelected ? ink : colors.ink2}
            weight={isSelected ? 'fill' : 'regular'}
          />
          {votes > 0 && (
            <View style={styles.badge}>
              <Text type="badge" color="white" {...fixedText}>
                {votes}
              </Text>
            </View>
          )}
        </View>
        <Text
          type="dockLabel"
          color={isSelected ? (overClip ? 'white' : 'ink') : 'ink2'}
          numberOfLines={1}
          {...fixedText}>
          {label}
        </Text>
      </TabTrigger>
    );
  };

  return (
    <View style={styles.place}>
      <Glass
        kind={overClip ? 'overClip' : 'regular'}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        style={styles.dock}>
        {width > 0 && <Animated.View style={[styles.plate, { width: tabWidth }, plateStyle]} />}
        {dockTabs.slice(0, 2).map(renderTab)}
        <PressScale
          accessibilityLabel="New"
          accessibilityHint="Post a clip or make a story card"
          onPress={onPlus}
          style={[styles.plus, { backgroundColor: ink }]}>
          <Plus size={dock.plusIcon} color={colors.bg} weight="bold" />
        </PressScale>
        {dockTabs.slice(2).map(renderTab)}
      </Glass>
    </View>
  );
}

const styles = StyleSheet.create({
  place: {
    position: 'absolute',
    left: dock.inset,
    right: dock.inset,
    bottom: dock.bottom,
    alignItems: 'center',
    pointerEvents: 'box-none',
  },
  dock: {
    width: '100%',
    maxWidth: dock.maxWidth,
    height: dock.height,
    flexDirection: 'row',
    alignItems: 'center',
    gap: dock.gap,
    paddingHorizontal: dock.paddingX,
  },
  plate: {
    position: 'absolute',
    top: dock.paddingY,
    bottom: dock.paddingY,
    left: dock.paddingX,
    borderRadius: radius.capsule,
    backgroundColor: colors.plate,
  },
  tab: {
    flex: 1,
    height: dock.height - dock.paddingY * 2,
    alignItems: 'center',
    justifyContent: 'center',
    gap: dock.iconLabelGap,
  },
  plus: {
    width: dock.plus,
    height: dock.plus,
    marginHorizontal: dock.gap,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.capsule,
  },
  badge: {
    position: 'absolute',
    top: dock.badgeOffset.top,
    right: dock.badgeOffset.right,
    minWidth: dock.badge,
    height: dock.badge,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.capsule,
    backgroundColor: colors.badge,
  },
});
