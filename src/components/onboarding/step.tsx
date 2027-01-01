// The frame around every step after Welcome: the globe's place, Back with the progress line, a
// title, and one button that stays above the keyboard.

import { useRoute } from 'expo-router';
import { useNavigationState } from 'expo-router/react-navigation';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { screenMargin, size, space } from '@/constants/layout';

import { GlobePlace, type GlobePlaceProps } from './globe-place';
import { useGlobePlace } from './globe-stage';
import { aboveKeyboard, horizon, textInset } from './sizes';
import { StepHeader } from './step-header';

type StepProps = {
  title: string;
  message?: string;
  /** How much of onboarding is done, from 0 to 1. Left out on 1.6, which leads nowhere */
  done?: number;
  /** Off once going back could change nothing */
  canGoBack?: boolean;
  /** The globe over the words. Left out, it is the horizon */
  globe?: GlobePlaceProps;
  /** A button at the top right, such as Skip */
  end?: ReactNode;
  /** What went wrong, in red under the content */
  problem?: string | null;
  children?: ReactNode;
  footer?: ReactNode;
};

export function Step({ title, message, done, canGoBack = true, globe = { at: 'horizon' }, end, problem, children, footer }: StepProps) {
  const { height } = useWindowDimensions();
  const { top, bottom } = useSafeAreaInsets();
  const isStop = done === undefined;
  const { words } = useGlobePlace(globe.at);
  // Someone who comes back to finish starts here, with no step before it. Later steps don't change
  // that. A step that is fading out is no longer in the list, and keeps its Back button.
  const { key } = useRoute();
  const hasBefore = useNavigationState((state) => state.routes.findIndex((route) => route.key === key) !== 0);
  const underFooter = bottom + space.s8;

  return (
    <View style={styles.screen}>
      <GlobePlace {...globe} />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        // The room kept for the home indicator is not needed above a keyboard.
        keyboardVerticalOffset={aboveKeyboard - underFooter}
        style={styles.fill}>
        <StepHeader done={done} canGoBack={!isStop && canGoBack && hasBefore} end={end} />
        <ScrollView
          alwaysBounceVertical={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.content,
            { paddingTop: Math.max(space.s24, (isStop ? height * horizon.stopTitle : words) - top - size.navButton) },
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
