import { Stack } from 'expo-router';

import { DraftProvider } from '@/components/onboarding/draft';
import { colors } from '@/constants/colors';
import { useEntry } from '@/hooks/use-entry';

/** Once the account exists the steps before it are gone, because a birth date can't be changed (R19). */
export default function OnboardingLayout() {
  const hasAccount = useEntry().stage === 'name';
  return (
    <DraftProvider>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg2 } }}>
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
        </Stack.Protected>
      </Stack>
    </DraftProvider>
  );
}
