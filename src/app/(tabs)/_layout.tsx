import { usePathname, useSegments } from 'expo-router';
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
import { useEntry } from '@/hooks/use-entry';
import { getTrips } from '@/lib/data/trips';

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
  const { account, refresh } = useEntry();
  const lock = account?.postingLockedBy ?? null;
  const segments: string[] = useSegments();
  const openVotes = useOpenVotes();
  const selected = dockTabs.find((tab) => tab.name === segments[1])?.name ?? 'home';
  // An open trip is a map with its own sheet at the bottom, and a past trip is a page of its own
  // (mock 2.5), so the dock steps aside for both.
  const onTrip = segments[2] === '[trip]' || segments[2] === '[pastTrip]';

  const openPlus = () => {
    setPlusOpen(true);
    // A birthday or a newly confirmed number opens posting without closing the app.
    void refresh();
  };

  return (
    <Tabs style={styles.root}>
      <TabSlot renderFn={renderFadingTab} />
      {/* Tells the router which tabs exist. The dock is what you see. */}
      <TabList style={styles.hidden}>
        {dockTabs.map(({ name, href }) => (
          <TabTrigger key={name} name={name} href={href} />
        ))}
      </TabList>
      {!onTrip && <Dock selected={selected} openVotes={openVotes} onPlus={openPlus} />}
      <PlusSheet
        visible={plusOpen}
        postingLock={lock === 'terms-not-accepted' ? null : lock}
        onClose={() => setPlusOpen(false)}
      />
    </Tabs>
  );
}

/** Open votes across every trip ahead, counted again on each move between screens. */
function useOpenVotes(): number {
  const pathname = usePathname();
  const [openVotes, setOpenVotes] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    getTrips().then(
      (trips) => {
        if (isCurrent) setOpenVotes(trips.reduce((sum, trip) => sum + trip.openVotes, 0));
      },
      // Signed out or offline. The badge stays as it was, and Trips itself says what went wrong.
      () => {},
    );
    return () => {
      isCurrent = false;
    };
  }, [pathname]);

  return openVotes;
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
