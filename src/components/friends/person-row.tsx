import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/clip/avatar';
import { personRow } from '@/components/friends/sizes';
import { PressScale } from '@/components/ui/press-scale';
import { Text } from '@/components/ui/text';
import { size } from '@/constants/layout';
import type { Person } from '@/lib/shapes';

type PersonRowProps = {
  person: Person;
  /** Under the name, such as "31 cities · 12 countries" */
  line?: string | null;
  /** A button or a word at the end. It is pressed by itself, apart from the row */
  trailing?: ReactNode;
  onPress: () => void;
};

/** One person in a list (7.3, 7.4): their photo or initials, their name and one line. */
export function PersonRow({ person, line, trailing, onPress }: PersonRowProps) {
  return (
    <View style={styles.row}>
      <PressScale
        accessibilityLabel={[person.name, line].filter(Boolean).join(', ')}
        onPress={onPress}
        style={styles.who}>
        <Avatar person={person} size={size.avatar} type="footnoteStrong" />
        <View style={styles.words}>
          <Text numberOfLines={1}>{person.name}</Text>
          {line != null && (
            <Text type="subhead" color="ink2" numberOfLines={1}>
              {line}
            </Text>
          )}
        </View>
      </PressScale>
      {trailing}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: personRow.gap,
    minHeight: personRow.height,
  },
  who: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: personRow.gap,
    minHeight: personRow.height,
  },
  words: {
    flex: 1,
  },
});
