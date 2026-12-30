// Version B's words: a title, a hairline, and rows of time and place that fill in as each is reached,
// set on plain ground under the picture. No card.

import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { PICTURE } from '@/components/reveal/b/plates-film';
import { rowOpacity } from '@/components/reveal/film';
import type { TitlesProps } from '@/components/reveal/film-player';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { screenMargin, size, space } from '@/constants/layout';

/** Wide enough for "23:59" in the mono face, so the names line up. */
const TIME = 52;

export function PlatesTitles({ words, opacity, t }: TitlesProps) {
  const { height } = useWindowDimensions();
  return (
    <View style={[styles.words, { top: Math.round(height * PICTURE) + space.s24, opacity }]}>
      <Text type="largeTitle">{words.title}</Text>
      {words.under && (
        <Text type="subhead" color="ink2">
          {words.under}
        </Text>
      )}
      <View style={styles.rule} />
      {words.rows.map((row) => (
        <View key={`${row.time} ${row.text}`} style={[styles.row, { opacity: rowOpacity(row, t) }]}>
          <Text type="data" color="ink2" style={styles.time}>
            {row.time ?? ''}
          </Text>
          <Text type={row.time === null ? 'footnote' : 'body'} color={row.time === null ? 'ink3' : 'ink'} numberOfLines={1} style={styles.place}>
            {row.text}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  words: {
    position: 'absolute',
    left: screenMargin,
    right: screenMargin,
    pointerEvents: 'none',
  },
  rule: {
    height: size.hairline,
    marginTop: space.s16,
    marginBottom: space.s12,
    backgroundColor: colors.ink3,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'baseline',
    minHeight: space.s24,
  },
  time: {
    width: TIME,
  },
  place: {
    flex: 1,
  },
});
