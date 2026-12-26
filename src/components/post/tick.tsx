import { Check } from 'phosphor-react-native/src/icons/Check';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { radius } from '@/constants/layout';

import { pickGrid } from './sizes';

type TickProps = {
  on: boolean;
  /** Shown in place of the tick, for the order things were picked in */
  number?: number;
  /** White, to be seen on any photograph */
  overPicture?: boolean;
};

export function Tick({ on, number, overPicture = false }: TickProps) {
  return (
    <View style={[styles.tick, { borderColor: overPicture ? colors.white : colors.ink3 }, on && styles.on]}>
      {on &&
        (number === undefined ? (
          <Check size={pickGrid.tick * 0.6} color={colors.bg} weight="bold" />
        ) : (
          <Text type="footnoteStrong" color="bg" allowFontScaling={false}>
            {number}
          </Text>
        ))}
    </View>
  );
}

const styles = StyleSheet.create({
  tick: {
    width: pickGrid.tick,
    height: pickGrid.tick,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.capsule,
    borderWidth: pickGrid.tickBorder,
  },
  on: {
    borderColor: colors.ink,
    backgroundColor: colors.ink,
  },
});
