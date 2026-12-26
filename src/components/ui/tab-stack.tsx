import { Stack } from 'expo-router';

import { colors } from '@/constants/colors';

/** Each tab keeps its own stack, so it remembers where you were. */
export function TabStack() {
  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}
    />
  );
}
