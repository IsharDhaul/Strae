import { Redirect, router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { usePosting } from '@/components/post/posting';
import { EmptyState } from '@/components/ui/states';
import { BackButton, TopBar } from '@/components/ui/top-bar';

const checked = 'A person checks every clip before anyone else sees it.';

const words = {
  posting: { title: 'Carry on, this keeps going', message: checked },
  posted: { title: 'Waiting for a check', message: checked },
  failed: {
    title: 'Posting stopped',
    message: 'Your clips are kept until you close Strae. Try again from the bar above.',
  },
} as const;

/** Where Post leads (mock 6.6). The bar at the top is the floating one from the app's root layout. */
export default function PostingScreen() {
  const { kind } = usePosting();
  if (kind === 'idle') return <Redirect href="/post" />;

  return (
    <View style={styles.screen}>
      <TopBar left={<BackButton />} />
      <EmptyState
        {...words[kind]}
        action={{ label: 'Done', onPress: () => router.dismissTo('/home') }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
});
