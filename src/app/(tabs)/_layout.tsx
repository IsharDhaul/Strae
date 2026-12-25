import { useSegments } from 'expo-router';
import {
  defaultTabsSlotRender,
  TabList,
  Tabs,
  TabSlot,
  TabTrigger,
  type TabsSlotRenderOptions,
} from 'expo-router/ui';
import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { Dock, dockTabs } from '@/components/ui/dock';
import { PlusSheet } from '@/components/ui/plus-sheet';
import { colors } from '@/constants/colors';
import { timings } from '@/constants/motion';

type RenderTab = typeof defaultTabsSlotRender;

const renderFadingTab: RenderTab = (descriptor, options: TabsSlotRenderOptions) =>
  defaultTabsSlotRender(
    {
      ...descriptor,
      render: () => <FadeIn visible={options.isFocused}>{descriptor.render()}</FadeIn>,
    },
    options,
  );

export default function TabsLayout() {
  const [plusOpen, setPlusOpen] = useState(false);
  const segments: string[] = useSegments();
  const selected = dockTabs.find((tab) => tab.name === segments[1])?.name ?? 'home';
  // An open trip is a map with its own sheet at the bottom, so the dock steps aside.
  const onTrip = segments[2] === '[trip]';

  return (
    <Tabs style={styles.root}>
      <TabSlot renderFn={renderFadingTab} />
      {/* Tells the router which tabs exist. The dock is what you see. */}
      <TabList style={styles.hidden}>
        {dockTabs.map(({ name, href }) => (
          <TabTrigger key={name} name={name} href={href} />
        ))}
      </TabList>
      {/* No votes and no accounts exist yet, so there is no badge and nobody is locked out. */}
      {!onTrip && <Dock selected={selected} openVotes={0} onPlus={() => setPlusOpen(true)} />}
      <PlusSheet visible={plusOpen} postingLocked={false} onClose={() => setPlusOpen(false)} />
    </Tabs>
  );
}

function FadeIn({ visible, children }: { visible: boolean; children: ReactNode }) {
  const opacity = useSharedValue(0);

  useEffect(() => {
    opacity.set(visible ? withTiming(1, { duration: timings.tabFade * 1000 }) : 0);
  }, [opacity, visible]);

  const style = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  return <Animated.View style={[styles.root, style]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  hidden: {
    display: 'none',
  },
});
