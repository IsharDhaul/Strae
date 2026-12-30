// Version A's words: set straight on the picture at the top left, over the far ground. A time, a
// name, one line of facts. No card, no icon.

import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { TitlesProps } from '@/components/reveal/film-player';
import { Text } from '@/components/ui/text';
import { screenMargin, space } from '@/constants/layout';

export function RideTitles({ words, opacity }: TitlesProps) {
  const { top } = useSafeAreaInsets();
  return (
    <View style={[styles.words, { top: top + space.s32, opacity }]}>
      {words.over && (
        <Text type="data" color="ink2">
          {words.over}
        </Text>
      )}
      <Text type={words.isPassing ? 'title3' : 'largeTitle'} color={words.isPassing ? 'ink2' : 'ink'}>
        {words.title}
      </Text>
      {words.under && (
        <Text type="subhead" color="ink2">
          {words.under}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  words: {
    position: 'absolute',
    left: screenMargin,
    right: screenMargin,
    gap: space.s4,
    pointerEvents: 'none',
  },
});
