import { Redirect, router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { usePosting } from '@/components/post/posting';
import { PostingBar } from '@/components/post/posting-bar';
import { EmptyState } from '@/components/ui/states';
import { BackButton, TopBar } from '@/components/ui/top-bar';
import { size } from '@/constants/layout';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Mock 6.6. The mock floats this bar over whatever comes next, which needs a line in the app's root
 * layout. Until then it lives here, and posting carries on after this screen is closed.
 */
export default function PostingScreen() {
  const { top } = useSafeAreaInsets();
  const { kind } = usePosting();
  if (kind === 'idle') return <Redirect href="/post" />;

  return (
    <View style={styles.screen}>
      <TopBar left={<BackButton />} />
      <View style={[styles.bar, { top }]}>
        <PostingBar />
      </View>
      <EmptyState
        title={kind === 'posted' ? 'Waiting for a check' : 'Carry on, this keeps going'}
        message="A person checks every clip before anyone else sees it."
        action={{ label: 'Done', onPress: () => router.dismissTo('/home') }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    minHeight: size.navButton,
    alignItems: 'center',
    pointerEvents: 'box-none',
  },
});
