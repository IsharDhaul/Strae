import { router, usePathname } from 'expo-router';
import { Check } from 'phosphor-react-native/src/icons/Check';
import { WarningCircle } from 'phosphor-react-native/src/icons/WarningCircle';
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Glass } from '@/components/ui/glass';
import { PressScale } from '@/components/ui/press-scale';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { size, space } from '@/constants/layout';
import { timings } from '@/constants/motion';

import { retryPosting, usePosting } from './posting';

const POSTED_SECONDS = 5;
/** Their top row leaves no room in the middle, so the bar goes under it. */
const FULL_TOP_ROW = ['/home', '/reels', '/trips'];

/** Floats over whatever screen is open while clips are being posted (mock 6.6). */
export function FloatingPostingBar() {
  const { top } = useSafeAreaInsets();
  const { kind } = usePosting();
  const path = usePathname();
  const onPostingScreen = path === '/post/posting';
  // The other Post a clip screens have their title here.
  const preparingAnother = path.startsWith('/post') && !onPostingScreen;
  const [gone, setGone] = useState(false);

  // "Posted" leaves by itself. A failure stays until it is tried again.
  useEffect(() => {
    if (kind !== 'posted' || onPostingScreen) return;
    const timer = setTimeout(() => setGone(true), POSTED_SECONDS * 1000);
    return () => {
      clearTimeout(timer);
      setGone(false);
    };
  }, [kind, onPostingScreen]);

  if (kind === 'idle' || gone || preparingAnother) return null;
  return (
    <Animated.View
      entering={FadeIn.duration(timings.slowFade * 1000)}
      exiting={FadeOut.duration(timings.slowFade * 1000)}
      style={[styles.place, { top: FULL_TOP_ROW.includes(path) ? top + size.navButton + space.s8 : top }]}>
      <PostingBar />
    </Animated.View>
  );
}

/** How far along posting is, then "Posted" with a link. */
function PostingBar() {
  const { kind, current, total, share } = usePosting();

  switch (kind) {
    case 'idle':
      return null;
    case 'posting':
      return (
        <Bar
          icon={<ActivityIndicator size="small" color={colors.ink} />}
          words={`Posting ${current} of ${total}`}
          detail={`${Math.round(share * 100)}%`}
        />
      );
    case 'failed':
      return (
        <PressScale accessibilityLabel={`Clip ${current} didn’t post. Try again`} onPress={retryPosting}>
          <Bar
            icon={<WarningCircle size={size.iconSmall} color={colors.red} />}
            words={`Clip ${current} didn’t post`}
            detail="Try again"
          />
        </PressScale>
      );
    case 'posted':
      return (
        <PressScale accessibilityLabel="Posted. See your clips" onPress={() => router.push({ pathname: '/profile', params: { tab: 'clips' } })}>
          <Bar
            icon={<Check size={size.iconSmall} color={colors.ink} weight="bold" />}
            words="Posted"
            detail="See your clips"
          />
        </PressScale>
      );
  }
}

function Bar({ icon, words, detail }: { icon: ReactNode; words: string; detail: string }) {
  return (
    <Glass kind="raised" style={styles.bar} accessibilityLiveRegion="polite">
      <View>{icon}</View>
      <Text type="subheadStrong">{words}</Text>
      <Text type="subhead" color="ink2">
        {detail}
      </Text>
    </Glass>
  );
}

const styles = StyleSheet.create({
  place: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    pointerEvents: 'box-none',
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s8,
    minHeight: size.navButton,
    paddingHorizontal: space.s16,
  },
});
