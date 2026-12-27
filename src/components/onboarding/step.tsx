// The frame around every step after Welcome: the globe's place, Back with the progress line, a
// title, and one button that stays above the keyboard.

import { router } from 'expo-router';
import { CaretLeft } from 'phosphor-react-native/src/icons/CaretLeft';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { NavButton } from '@/components/ui/nav-button';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { navMargin, radius, screenMargin, size, space } from '@/constants/layout';

import { GlobePlace } from './globe-place';
import { aboveKeyboard, horizon, progress, textInset } from './sizes';

type StepProps = {
  title: string;
  message?: string;
  /** How much of onboarding is done, from 0 to 1. Left out on 1.6, which leads nowhere */
  done?: number;
  /** Off once going back could change nothing */
  canGoBack?: boolean;
  /** What went wrong, in red under the content */
  problem?: string | null;
  children?: ReactNode;
  footer?: ReactNode;
};

export function Step({ title, message, done, canGoBack = true, problem, children, footer }: StepProps) {
  const { height } = useWindowDimensions();
  const { top, bottom } = useSafeAreaInsets();
  const isStop = done === undefined;
  const underFooter = bottom + space.s8;

  return (
    <View style={styles.screen}>
      <GlobePlace at="horizon" />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        // The room kept for the home indicator is not needed above a keyboard.
        keyboardVerticalOffset={aboveKeyboard - underFooter}
        style={styles.fill}>
        <View style={[styles.header, { marginTop: top }]}>
          {!isStop && canGoBack && (
            <NavButton
              label="Back"
              icon={<CaretLeft size={size.iconSmall} color={colors.ink} weight="bold" />}
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/welcome'))}
            />
          )}
          {!isStop && (
            <View
              accessible
              accessibilityRole="progressbar"
              accessibilityLabel="Setting up your account"
              accessibilityValue={{ min: 0, max: 100, now: Math.round(done * 100) }}
              style={[styles.track, !canGoBack && styles.trackAlone]}>
              <View style={[styles.done, { width: `${done * 100}%` }]} />
            </View>
          )}
        </View>
        <ScrollView
          alwaysBounceVertical={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.content,
            { paddingTop: Math.max(space.s24, height * (isStop ? horizon.stopTitle : horizon.title) - top - size.navButton) },
          ]}
          style={styles.fill}>
          <Text type="title1" accessibilityRole="header">
            {title}
          </Text>
          {message !== undefined && (
            <Text type={isStop ? 'body' : 'subhead'} color="ink2" style={isStop ? styles.stopMessage : styles.message}>
              {message}
            </Text>
          )}
          {children}
          {!!problem && (
            <Text type="subhead" color="red" accessibilityRole="alert" style={styles.problem}>
              {problem}
            </Text>
          )}
        </ScrollView>
        {footer !== undefined && <View style={[styles.footer, { paddingBottom: underFooter }]}>{footer}</View>}
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg2,
  },
  fill: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: progress.gap,
    height: size.navButton,
    paddingLeft: navMargin,
    paddingRight: navMargin + progress.end,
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
  content: {
    flexGrow: 1,
    paddingHorizontal: screenMargin + textInset,
    paddingBottom: space.s16,
  },
  message: {
    marginTop: space.s8,
  },
  stopMessage: {
    marginTop: space.s12,
  },
  problem: {
    marginTop: space.s16,
  },
  footer: {
    gap: space.s12,
    paddingTop: space.s8,
    paddingHorizontal: screenMargin,
  },
});
