import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ClipFeed } from '@/components/clip/clip-feed';
import { FeedTabs, type FeedTab } from '@/components/clip/feed-tabs';
import { Toast, useToast } from '@/components/clip/toast';
import { colors } from '@/constants/colors';
import { dock } from '@/constants/layout';
import type { FeedSource } from '@/lib/shapes';

const forYou: FeedSource = { kind: 'for-you' };
const following: FeedSource = { kind: 'following' };
const dockSpace = dock.bottom + dock.height;

export default function ReelsScreen() {
  const [tab, setTab] = useState<FeedTab>('for-you');
  const { toast, showToast } = useToast();

  return (
    <View style={styles.screen}>
      {/* For You stays behind Following, so going back returns to the same clip. */}
      <View style={[styles.feed, tab !== 'for-you' && styles.behind]}>
        <ClipFeed source={forYou} isShown={tab === 'for-you'} bottomSpace={dockSpace} showToast={showToast} />
      </View>
      {/* Read again each time, so someone just followed is in it. */}
      {tab === 'following' && (
        <View style={styles.feed}>
          <ClipFeed source={following} bottomSpace={dockSpace} showToast={showToast} onForYou={() => setTab('for-you')} />
        </View>
      )}
      {/* A toast takes the place of the two names while it is up. */}
      {!toast && <FeedTabs selected={tab} onSelect={setTab} />}
      <Toast toast={toast} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  feed: StyleSheet.absoluteFill,
  behind: {
    opacity: 0,
    pointerEvents: 'none',
  },
});
