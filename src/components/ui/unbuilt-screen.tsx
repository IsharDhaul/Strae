import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { EmptyState } from '@/components/ui/states';
import { Text } from '@/components/ui/text';
import { BackButton, TopBar } from '@/components/ui/top-bar';
import { colors } from '@/constants/colors';
import { screenMargin, space } from '@/constants/layout';

type UnbuiltScreenProps = {
  /** What will be here */
  name: string;
  /** Tabs pass their own bar. Everything else gets a back button */
  bar?: ReactNode;
  /** The large title, on the tabs that have one */
  title?: string;
};

/** Holds a route's place until its piece in docs/phase-1.md is built. */
export function UnbuiltScreen({ name, bar, title }: UnbuiltScreenProps) {
  return (
    <View style={styles.screen}>
      {bar ?? <TopBar left={<BackButton />} />}
      {title !== undefined && (
        <Text type="largeTitle" accessibilityRole="header" style={styles.title}>
          {title}
        </Text>
      )}
      <EmptyState title="Nothing here yet" message={`${name} isn’t built yet.`} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  title: {
    marginTop: space.s8,
    paddingHorizontal: screenMargin,
  },
});
