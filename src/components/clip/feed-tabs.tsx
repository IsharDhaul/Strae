import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { clipLayout } from '@/components/clip/clip-layout';
import { PressScale } from '@/components/ui/press-scale';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { radius, space } from '@/constants/layout';

export type FeedTab = 'for-you' | 'following';

const tabs: { name: FeedTab; label: string }[] = [
  { name: 'for-you', label: 'For You' },
  { name: 'following', label: 'Following' },
];

export function FeedTabs({ selected, onSelect }: { selected: FeedTab; onSelect: (tab: FeedTab) => void }) {
  const { top } = useSafeAreaInsets();
  return (
    <View accessibilityRole="tablist" style={[styles.tabs, { top: top + space.s4 }]}>
      {tabs.map(({ name, label }) => (
        <PressScale
          key={name}
          accessibilityRole="tab"
          accessibilityLabel={label}
          aria-selected={name === selected}
          hitSlop={space.s8}
          onPress={() => onSelect(name)}
          style={styles.tab}>
          <Text type="callout" color="white" style={[styles.label, name !== selected && styles.other]}>
            {label}
          </Text>
          <View style={[styles.underline, name !== selected && styles.hidden]} />
        </PressScale>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  tabs: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    gap: space.s20,
  },
  tab: {
    alignItems: 'center',
    gap: space.s4,
  },
  label: {
    fontWeight: '600',
  },
  other: {
    opacity: 0.66,
  },
  underline: {
    width: clipLayout.tabUnderline.width,
    height: clipLayout.tabUnderline.height,
    borderRadius: radius.capsule,
    backgroundColor: colors.white,
  },
  hidden: {
    opacity: 0,
  },
});
