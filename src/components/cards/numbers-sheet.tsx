// "Numbers on the card": which numbers print, and whether the card shows where the trip started
// from. The starting city is off for everyone until they turn it on, because a posted card is
// public and it says roughly where they live (PRD section 6.6).

import { Check } from 'phosphor-react-native/src/icons/Check';
import { StyleSheet, Switch, View } from 'react-native';

import { PressScale } from '@/components/ui/press-scale';
import { Row, RowGroup } from '@/components/ui/row';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { disabledOpacity, radius, size, space } from '@/constants/layout';
import type { CardNumber } from '@/lib/shapes';

import { numberLabel, numbersOn, type Design } from './designs';

type Props = {
  visible: boolean;
  onClose: () => void;
  design: Design;
  ticked: CardNumber[];
  /** What is known for this card. The rest can't be ticked */
  known: CardNumber[];
  onTick: (number: CardNumber, isOn: boolean) => void;
  /** Null for a card with no route on it, which has no switch */
  startingCity: { isOn: boolean; isKnown: boolean; onChange: (isOn: boolean) => void } | null;
};

export function NumbersSheet({ visible, onClose, design, ticked, known, onTick, startingCity }: Props) {
  const numbers = numbersOn(design);
  return (
    <Sheet visible={visible} onClose={onClose} title="Numbers on the card">
      <View style={styles.content}>
        {numbers.length > 0 && (
          <RowGroup>
            {numbers.map((number) => {
              const isKnown = known.includes(number);
              const isOn = isKnown && ticked.includes(number);
              return (
                <PressScale
                  key={number}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: isOn, disabled: !isKnown }}
                  accessibilityLabel={numberLabel(design, number)}
                  disabled={!isKnown}
                  onPress={() => onTick(number, !isOn)}
                  style={!isKnown && styles.unknown}>
                  <Row
                    title={numberLabel(design, number)}
                    subtitle={isKnown ? undefined : 'Not known for this one'}
                    trailing={
                      <View style={[styles.tick, isOn && styles.ticked]}>{isOn && <Check size={14} weight="bold" color={colors.bg} />}</View>
                    }
                  />
                </PressScale>
              );
            })}
          </RowGroup>
        )}

        {startingCity && (
          <>
            <RowGroup>
              <Row
                title="Show my starting city"
                trailing={
                  <Switch
                    accessibilityLabel="Show my starting city"
                    value={startingCity.isOn && startingCity.isKnown}
                    disabled={!startingCity.isKnown}
                    onValueChange={startingCity.onChange}
                    trackColor={{ true: colors.tide2, false: colors.s3 }}
                    thumbColor={colors.white}
                  />
                }
              />
            </RowGroup>
            <Text type="footnote" color="ink3" style={styles.note}>
              {startingCity.isKnown
                ? 'Off, the card starts at the trip’s first city and leaves out the miles from home. A posted card is public, and your starting city says roughly where you live.'
                : 'This iPhone doesn’t know where this trip started from, so the card starts at its first city.'}
            </Text>
          </>
        )}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: space.s12,
  },
  unknown: {
    opacity: disabledOpacity,
  },
  tick: {
    width: size.icon,
    height: size.icon,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.capsule,
    borderWidth: 1.5,
    borderColor: colors.ink3,
  },
  ticked: {
    borderColor: colors.ink,
    backgroundColor: colors.ink,
  },
  note: {
    paddingHorizontal: space.s4,
  },
});
