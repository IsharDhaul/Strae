import { Stack } from 'expo-router';

import { DraftProvider } from '@/components/onboarding/draft';
import { GlobeStage } from '@/components/onboarding/globe-stage';
import { colors } from '@/constants/colors';
import { useEntry } from '@/hooks/use-entry';

/** Once the account exists the steps before it are gone, because a birth date can't be changed (R19). */
export default function OnboardingLayout() {
  const hasAccount = useEntry().stage === 'signing-up';
  return (
    <DraftProvider>
      <GlobeStage>
        {/* Steps fade, so the globe behind them stays one object. A push would slide it away. */}
        <Stack
          screenOptions={{ headerShown: false, animation: 'fade', contentStyle: { backgroundColor: colors.bg2 } }}>
          <Stack.Protected guard={!hasAccount}>
            <Stack.Screen name="welcome" />
            <Stack.Screen name="phone" />
            <Stack.Screen name="email" />
            <Stack.Screen name="code" />
            <Stack.Screen name="birth-date" />
            <Stack.Screen name="not-available" />
            <Stack.Screen name="under-18" />
          </Stack.Protected>
          <Stack.Protected guard={hasAccount}>
            <Stack.Screen name="name" />
            <Stack.Screen name="home-area" />
            <Stack.Screen name="travels-for" />
            <Stack.Screen name="with-and-pace" />
            <Stack.Screen name="photo-access" />
            <Stack.Screen name="photo-import" />
            <Stack.Screen name="review-trips" />
            <Stack.Screen name="places-by-hand" />
            <Stack.Screen name="who-can-see" />
            <Stack.Screen name="your-globe" />
          </Stack.Protected>
        </Stack>
      </GlobeStage>
    </DraftProvider>
  );
}
