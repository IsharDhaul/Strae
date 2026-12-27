import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { size, space } from '@/constants/layout';

import { factLabel } from './sizes';

/** Plain facts in two columns: 1.7 and 1.13. */
export function Facts({ facts }: { facts: readonly (readonly [label: string, value: string])[] }) {
  return (
    <View style={styles.facts}>
      {facts.map(([label, value], index) => (
        <View key={label} accessible style={[styles.fact, index > 0 && styles.line]}>
          <Text type="subhead" color="ink3" style={styles.label}>
            {label}
          </Text>
          <Text type="subhead" style={styles.value}>
            {value}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  facts: {
    marginTop: space.s20,
  },
  fact: {
    flexDirection: 'row',
    paddingVertical: size.stackGap,
  },
  line: {
    borderTopWidth: size.hairline,
    borderColor: colors.line,
  },
  label: {
    width: factLabel,
    paddingRight: space.s8,
  },
  value: {
    flex: 1,
  },
});
