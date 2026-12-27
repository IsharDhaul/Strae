import { router } from 'expo-router';
import { CaretLeft } from 'phosphor-react-native/src/icons/CaretLeft';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { NavButton } from '@/components/ui/nav-button';
import { colors } from '@/constants/colors';
import { navMargin, radius, size } from '@/constants/layout';

import { progress } from './sizes';

type StepHeaderProps = {
  /** How much of onboarding is done, from 0 to 1. Left out, there is no line */
  done?: number;
  canGoBack?: boolean;
  /** A button at the far end, such as Skip */
  end?: ReactNode;
};

/** Back, the progress line, and sometimes one more button. */
export function StepHeader({ done, canGoBack = true, end }: StepHeaderProps) {
  const { top } = useSafeAreaInsets();
  return (
    <View style={[styles.header, { marginTop: top }]}>
      {canGoBack && (
        <NavButton
          label="Back"
          icon={<CaretLeft size={size.iconSmall} color={colors.ink} weight="bold" />}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/welcome'))}
        />
      )}
      {done === undefined ? (
        <View style={styles.gap} />
      ) : (
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel="Setting up your account"
          accessibilityValue={{ min: 0, max: 100, now: Math.round(done * 100) }}
          style={[styles.track, !canGoBack && styles.trackAlone]}>
          <View style={[styles.done, { width: `${done * 100}%` }]} />
        </View>
      )}
      {end !== undefined ? end : done !== undefined && <View style={styles.end} />}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: progress.gap,
    minHeight: size.navButton,
    paddingHorizontal: navMargin,
  },
  gap: {
    flex: 1,
  },
  end: {
    width: progress.end - progress.gap,
  },
  track: {
    flex: 1,
    height: progress.height,
    borderRadius: radius.capsule,
    backgroundColor: colors.grabber,
    overflow: 'hidden',
  },
  // Keeps the line where it was on the steps that have a Back button.
  trackAlone: {
    marginLeft: size.navButton + progress.gap,
  },
  done: {
    height: '100%',
    borderRadius: radius.capsule,
    backgroundColor: colors.ink,
  },
});
