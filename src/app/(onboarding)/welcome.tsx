import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useDraft } from '@/components/onboarding/draft';
import { GlobePlace } from '@/components/onboarding/globe-place';
import { SignUpSheet } from '@/components/onboarding/sign-up-sheet';
import { welcome } from '@/components/onboarding/sizes';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { Wordmark } from '@/components/ui/wordmark';
import { colors } from '@/constants/colors';
import { screenMargin, space } from '@/constants/layout';

/** 1.1. "Turn the globe" joins it when there is a globe to turn (S1). */
export default function WelcomeScreen() {
  const { top, bottom } = useSafeAreaInsets();
  const { change } = useDraft();
  const [signingUp, setSigningUp] = useState(false);

  return (
    <View style={[styles.screen, { paddingTop: top + welcome.wordmarkTop, paddingBottom: bottom + space.s4 }]}>
      <GlobePlace at="full" />
      <Animated.View
        entering={FadeIn.delay(welcome.wordmarkDelay * 1000)
          .duration(welcome.wordmarkFade * 1000)
          .easing(Easing.out(Easing.quad))}
        style={styles.words}>
        <Wordmark size={welcome.wordmark} />
        <Text color="ink2">See it. Like it. Go.</Text>
      </Animated.View>
      <View style={styles.actions}>
        <Button label="Get started" onPress={() => setSigningUp(true)} />
        <Button
          kind="text"
          label="I have an account"
          onPress={() => {
            change({ sawTerms: false });
            router.push('/phone');
          }}
        />
      </View>
      <SignUpSheet visible={signingUp} onClose={() => setSigningUp(false)} />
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
  actions: {
    gap: space.s8,
  },
});
