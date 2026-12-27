import { ArrowUpLeft } from 'phosphor-react-native/src/icons/ArrowUpLeft';
import { ClockCounterClockwise } from 'phosphor-react-native/src/icons/ClockCounterClockwise';
import { User } from 'phosphor-react-native/src/icons/User';
import { StyleSheet } from 'react-native';

import { recentRow, resultRow } from '@/components/search/sizes';
import { keyOf, type Recent } from '@/components/search/use-recents';
import { PressScale } from '@/components/ui/press-scale';
import { RowList } from '@/components/ui/row';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { size } from '@/constants/layout';

/** Recent searches, each going back to what it opened. */
export function RecentRows({ recents, onPress }: { recents: Recent[]; onPress: (recent: Recent) => void }) {
  return (
    <RowList>
      {recents.map((recent) => {
        const Icon = recent.kind === 'person' ? User : ClockCounterClockwise;
        const words = wordsOf(recent);
        return (
          <PressScale
            key={keyOf(recent)}
            accessibilityLabel={`${words}, recent search`}
            onPress={() => onPress(recent)}
            style={styles.row}>
            <Icon size={size.iconSmall} color={colors.ink3} />
            <Text numberOfLines={1} style={styles.words}>
              {words}
            </Text>
            <ArrowUpLeft size={size.chevron} color={colors.ink3} />
          </PressScale>
        );
      })}
    </RowList>
  );
}

function wordsOf(recent: Recent): string {
  if (recent.kind === 'page') return recent.name;
  return recent.kind === 'person' ? `@${recent.username}` : recent.words;
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: resultRow.gap,
    minHeight: recentRow,
  },
  words: {
    flex: 1,
  },
});
