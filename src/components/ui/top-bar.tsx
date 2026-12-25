import { router } from 'expo-router';
import { CaretLeft } from 'phosphor-react-native/src/icons/CaretLeft';
import { User } from 'phosphor-react-native/src/icons/User';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { NavButton } from '@/components/ui/nav-button';
import { PressScale } from '@/components/ui/press-scale';
import { colors } from '@/constants/colors';
import { navMargin, radius, screenMargin, size, space } from '@/constants/layout';

type TopBarProps = {
  left?: ReactNode;
  right?: ReactNode;
  /** Home and Search line up with the content. Glass corner buttons sit further out */
  alignToContent?: boolean;
};

/** The row of round buttons under the status bar. */
export function TopBar({ left, right, alignToContent = false }: TopBarProps) {
  const { top } = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.bar,
        { paddingTop: top, paddingHorizontal: alignToContent ? screenMargin : navMargin },
      ]}>
      <View style={styles.side}>{left}</View>
      <View style={styles.side}>{right}</View>
    </View>
  );
}

export function BackButton() {
  return (
    <NavButton
      label="Back"
      icon={<CaretLeft size={size.iconSmall} color={colors.ink} weight="bold" />}
      // A link can open a screen with nothing behind it, so Home is the way out.
      onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))}
    />
  );
}

/** Top right of Home and Search. Shows a person until sign-in gives us initials. */
export function ProfileButton() {
  return (
    <PressScale
      accessibilityLabel="Profile"
      hitSlop={(size.touch - size.profileButton) / 2}
      onPress={() => router.push('/profile')}
      style={styles.profile}>
      <User size={size.iconSmall} color={colors.ink} />
    </PressScale>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  side: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s12,
    minHeight: size.navButton,
  },
  profile: {
    width: size.profileButton,
    height: size.profileButton,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.capsule,
    borderWidth: size.hairline,
    borderColor: colors.glassEdge,
    backgroundColor: colors.s3,
  },
});
