import { router } from 'expo-router';
import { Check } from 'phosphor-react-native/src/icons/Check';
import { WarningCircle } from 'phosphor-react-native/src/icons/WarningCircle';
import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Glass } from '@/components/ui/glass';
import { PressScale } from '@/components/ui/press-scale';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { size, space } from '@/constants/layout';

import { retryPosting, usePosting } from './posting';

/** The small bar from mock 6.6: how far along posting is, then "Posted" with a link. */
export function PostingBar() {
  const { kind, current, total, share } = usePosting();

  switch (kind) {
    case 'idle':
      return null;
    case 'posting':
      return (
        <Bar
          icon={<ActivityIndicator size="small" color={colors.ink} />}
          words={`Posting ${current} of ${total}`}
          detail={`${Math.round(share * 100)}%`}
        />
      );
    case 'failed':
      return (
        <PressScale accessibilityLabel={`Clip ${current} didn’t post. Try again`} onPress={retryPosting}>
          <Bar
            icon={<WarningCircle size={size.iconSmall} color={colors.red} />}
            words={`Clip ${current} didn’t post`}
            detail="Try again"
          />
        </PressScale>
      );
    case 'posted':
      return (
        <PressScale accessibilityLabel="Posted. See your clips" onPress={() => router.push('/profile')}>
          <Bar
            icon={<Check size={size.iconSmall} color={colors.ink} weight="bold" />}
            words="Posted"
            detail="See your clips"
          />
        </PressScale>
      );
  }
}

function Bar({ icon, words, detail }: { icon: ReactNode; words: string; detail: string }) {
  return (
    <Glass kind="raised" style={styles.bar} accessibilityLiveRegion="polite">
      <View>{icon}</View>
      <Text type="subheadStrong">{words}</Text>
      <Text type="subhead" color="ink2">
        {detail}
      </Text>
    </Glass>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s8,
    minHeight: size.navButton,
    paddingHorizontal: space.s16,
  },
});
