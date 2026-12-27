import { Check } from 'phosphor-react-native/src/icons/Check';
import { StyleSheet, View } from 'react-native';
import Animated, { ReduceMotion, ZoomIn } from 'react-native-reanimated';

import { colors } from '@/constants/colors';
import { radius } from '@/constants/layout';
import { springs } from '@/constants/motion';

import { tick } from './sizes';

const { stiffness, damping, mass } = springs.lively;

/** The round tick at the end of a row. The row says whether it is chosen. */
export function Tick({ isOn }: { isOn: boolean }) {
  return (
    <View style={styles.tick}>
      {isOn && (
        <Animated.View
          entering={ZoomIn.springify().stiffness(stiffness).damping(damping).mass(mass).reduceMotion(ReduceMotion.System)}
          style={styles.on}>
          <Check size={tick.size * 0.6} color={colors.bg} weight="bold" />
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  tick: {
    width: tick.size,
    height: tick.size,
    borderRadius: radius.capsule,
    borderWidth: tick.border,
    borderColor: colors.grabber,
  },
  on: {
    ...StyleSheet.absoluteFill,
    margin: -tick.border,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.capsule,
    backgroundColor: colors.ink,
  },
});
