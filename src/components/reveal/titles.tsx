// The reveal's words: the place the traveller is at, set straight on the picture at the top left. A
// time and a name. No card, no icon.

import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Words } from '@/components/reveal/film';
import { Text } from '@/components/ui/text';
import { screenMargin, space } from '@/constants/layout';

export function Titles({ words, opacity }: { words: Words; opacity: number }) {
  const { top } = useSafeAreaInsets();
  return (
    <View style={[styles.words, { top: top + space.s32, opacity }]}>
      {words.over && (
        <Text type="data" color="ink2">
          {words.over}
        </Text>
      )}
      <Text type="largeTitle" numberOfLines={2}>
        {words.title}
      </Text>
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
