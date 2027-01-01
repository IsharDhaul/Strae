import { useFocusEffect } from 'expo-router';
import { HandGrabbing } from 'phosphor-react-native/src/icons/HandGrabbing';
import { useCallback, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GlobePlace } from '@/components/onboarding/globe-place';
import { SignUpSheet } from '@/components/onboarding/sign-up-sheet';
import { spins, waysInDelay, welcome } from '@/components/onboarding/sizes';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { Wordmark } from '@/components/ui/wordmark';
import { colors } from '@/constants/colors';
import { screenMargin, size, space } from '@/constants/layout';
import { springs, timings } from '@/constants/motion';

/** The hint never comes back once they have turned the globe. */
let hasTurned = false;

/** 1.1. The globe rises once, already turning, and can be turned before anything is asked. */
export default function WelcomeScreen() {
  const { top, bottom } = useSafeAreaInsets();
  const [showsWaysIn, setShowsWaysIn] = useState(false);
  // The title stays put while the sheet slides away.
  const [isBack, setIsBack] = useState(false);
  const open = (kind: 'new' | 'back') => {
    setIsBack(kind === 'back');
    setShowsWaysIn(true);
  };
  // Back from the phone or email step leads to the choice it came from, not to the bare globe.
  const wentToCode = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!wentToCode.current) return;
      const timer = setTimeout(() => {
        wentToCode.current = false;
        // `isBack` still holds which of the two titles they had.
        setShowsWaysIn(true);
      }, waysInDelay * 1000);
      return () => clearTimeout(timer);
    }, []),
  );
  const [showsHint, setShowsHint] = useState(!hasTurned);

  return (
    <View style={[styles.screen, { paddingTop: top + welcome.wordmarkTop, paddingBottom: bottom + space.s4 }]}>
      <GlobePlace
        at="full"
        spin={spins.welcome}
        move={springs.rise}
        interactive
        onTurned={() => {
          hasTurned = true;
          setShowsHint(false);
        }}
      />
      <Animated.View
        entering={FadeIn.delay(welcome.wordmarkDelay * 1000)
          .duration(welcome.wordmarkFade * 1000)
          .easing(Easing.out(Easing.quad))}
        pointerEvents="none"
        style={styles.words}>
        <Wordmark size={welcome.wordmark} />
        <Text color="ink2">See it. Like it. Go.</Text>
        {showsHint && (
          <Animated.View exiting={FadeOut.duration(timings.slowFade * 1000)} style={styles.hint}>
            <HandGrabbing size={size.chevron} color={colors.ink2} />
            <Text type="footnote" color="ink2">
              Turn the globe
            </Text>
          </Animated.View>
        )}
      </Animated.View>
      <View style={styles.actions}>
        <Button label="Get started" onPress={() => open('new')} />
        <Button kind="text" label="I have an account" onPress={() => open('back')} />
      </View>
      <SignUpSheet
        visible={showsWaysIn}
        isBack={isBack}
        onClose={() => setShowsWaysIn(false)}
        onGoToCode={() => {
          wentToCode.current = true;
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: screenMargin,
    backgroundColor: colors.bg2,
  },
  words: {
    gap: space.s8,
    paddingHorizontal: welcome.wordmarkInset,
  },
  hint: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: space.s8,
    marginTop: space.s24,
  },
  actions: {
    gap: space.s8,
  },
});
