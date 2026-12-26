import { Stack } from 'expo-router';

import { DraftsProvider } from '@/components/post/drafts';
import { PostingGate } from '@/components/post/posting-gate';
import { colors } from '@/constants/colors';

/** Every Post a clip screen sits behind the same check, even when a link opens one directly. */
export default function PostLayout() {
  return (
    <PostingGate>
      <DraftsProvider>
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
          {/* Swiping back from the left edge would fight with dragging the strip. */}
          <Stack.Screen name="trim" options={{ gestureEnabled: false }} />
          <Stack.Screen name="find" options={{ gestureEnabled: false }} />
        </Stack>
      </DraftsProvider>
    </PostingGate>
  );
}
