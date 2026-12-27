// What each person spends over the whole trip (11.1 to 11.7). Every step is the same width, so $10
// steps get as much room as $250 ones. Not set has no knob, so it can't be mistaken for $0.

import { useState } from 'react';
import { StyleSheet, TextInput, View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, usePanGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler';

import { slider } from '@/components/trip/sizes';
import { moneyText } from '@/components/trip/words';
import { PressScale } from '@/components/ui/press-scale';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { textStyles } from '@/constants/fonts';
import { radius, size, space } from '@/constants/layout';
import { BUDGET_STEPS, HIGHEST_TRIP_BUDGET, type Money } from '@/lib/shapes';

/** Each stretch of the track with one step size: where it starts, in money and in steps. */
const stretches = BUDGET_STEPS.map(({ upTo, step }, index) => {
  const from = index === 0 ? 0 : BUDGET_STEPS[index - 1].upTo;
  return { from, upTo, step, count: (upTo - from) / step };
});
const stepCount = stretches.reduce((sum, { count }) => sum + count, 0);

/** 0 to 1 along the track. A typed amount can sit between two steps. */
function shareOf(amount: number): number {
  let steps = 0;
  for (const { from, upTo, step, count } of stretches) {
    if (amount <= upTo) return (steps + (amount - from) / step) / stepCount;
    steps += count;
  }
  return 1;
}

function amountAt(share: number): number {
  let steps = Math.round(Math.min(1, Math.max(0, share)) * stepCount);
  for (const { from, step, count } of stretches) {
    if (steps <= count) return from + steps * step;
    steps -= count;
  }
  return HIGHEST_TRIP_BUDGET;
}

function nextStep(amount: number, by: 1 | -1): number {
  // From between two steps, the first move lands on the nearest one that way.
  const at = shareOf(amount) * stepCount;
  const step = by === 1 ? Math.floor(at + 1e-6) + 1 : Math.ceil(at - 1e-6) - 1;
  return amountAt(step / stepCount);
}

/** Where the step size changes, and the end. */
const marks = [0, ...BUDGET_STEPS.map(({ upTo }) => upTo)];

type BudgetSliderProps = {
  budget: Money | null;
  canChange: boolean;
  /** Null is Not set */
  onChange: (budget: Money | null) => void;
  /** The number pad has no key that closes it, so the screen shows Done meanwhile */
  onTyping: (isTyping: boolean) => void;
};

export function BudgetSlider({ budget, canChange, onChange, onTyping }: BudgetSliderProps) {
  const currency = budget?.currency ?? 'USD';
  const [width, setWidth] = useState(0);
  /** While a finger is down. */
  const [held, setHeld] = useState<number | null>(null);
  const [typed, setTyped] = useState<string | null>(null);
  const amount = held ?? budget?.amount ?? null;
  const share = amount === null ? 0 : shareOf(amount);

  const amountUnder = (x: number) => amountAt(width > 0 ? x / width : 0);
  const pan = usePanGesture({
    enabled: canChange,
    runOnJS: true,
    // Sideways moves the knob. Up and down still scrolls the page.
    activeOffsetX: [-space.s4, space.s4],
    failOffsetY: [-space.s12, space.s12],
    onUpdate: (event) => setHeld(amountUnder(event.x)),
    onDeactivate: (event) => {
      setHeld(null);
      onChange({ amount: amountUnder(event.x), currency });
    },
    // Taken over by something else, such as a call. The amount goes back.
    onFinalize: () => setHeld(null),
  });
  const tap = useTapGesture({
    enabled: canChange,
    runOnJS: true,
    onActivate: (event) => onChange({ amount: amountUnder(event.x), currency }),
  });
  const touch = useSimultaneousGestures(pan, tap);

  const finishTyping = () => {
    if (typed === null) return;
    const digits = typed.replace(/\D/g, '');
    const next = digits === '' ? null : Math.min(Number(digits), HIGHEST_TRIP_BUDGET);
    setTyped(null);
    onTyping(false);
    if (next !== (budget?.amount ?? null)) onChange(next === null ? null : { amount: next, currency });
  };

  const words = amount === null ? 'Not set' : moneyText({ amount, currency });
  const isHeld = held !== null;

  return (
    <View style={styles.row}>
      <View style={styles.line}>
        <Text style={styles.label}>Budget, each person</Text>
        {typed !== null ? (
          <TextInput
            accessibilityLabel="Budget, each person"
            autoFocus
            keyboardType="number-pad"
            maxLength={String(HIGHEST_TRIP_BUDGET).length}
            onBlur={finishTyping}
            onChangeText={setTyped}
            onSubmitEditing={finishTyping}
            placeholder="Not set"
            placeholderTextColor={colors.ink3}
            selectTextOnFocus
            selectionColor={colors.tide}
            style={[textStyles.body, styles.input]}
            value={typed}
          />
        ) : canChange ? (
          <PressScale
            accessibilityLabel={`Type a budget, now ${words}`}
            hitSlop={space.s12}
            onPress={() => {
              setTyped(budget ? String(Math.round(budget.amount)) : '');
              onTyping(true);
            }}>
            <Text color={isHeld ? 'tide' : 'ink2'}>{words}</Text>
          </PressScale>
        ) : (
          <Text color="ink2">{words}</Text>
        )}
      </View>
      <GestureDetector gesture={touch}>
        <View
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel="Budget, each person"
          accessibilityValue={{ text: words }}
          accessibilityState={{ disabled: !canChange }}
          accessibilityActions={canChange ? [{ name: 'increment' }, { name: 'decrement' }] : []}
          onAccessibilityAction={({ nativeEvent }) => {
            const by = nativeEvent.actionName === 'increment' ? 1 : -1;
            onChange({ amount: nextStep(budget?.amount ?? 0, by), currency });
          }}
          onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}
          style={styles.touch}>
          <View style={styles.track} />
          {amount !== null && (
            <View style={[styles.fill, { width: `${share * 100}%` }, !canChange && styles.lockedFill]} />
          )}
          {marks.slice(1, -1).map((mark) => (
            <View key={mark} style={[styles.notch, { left: `${shareOf(mark) * 100}%` }]} />
          ))}
          {amount !== null && !canChange && <View style={[styles.mark, { left: `${share * 100}%` }]} />}
          {amount !== null && canChange && (
            <View style={[styles.knobPlace, { left: `${share * 100}%` }]}>
              {isHeld && <View style={styles.halo} />}
              <View style={[styles.knob, isHeld && styles.heldKnob]} />
            </View>
          )}
        </View>
      </GestureDetector>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.marks}>
        {marks.map((mark, index) => {
          const isLast = index === marks.length - 1;
          const place = index === 0 ? styles.firstMark : isLast ? styles.lastMark : { left: shareOf(mark) * width - MARK_WIDTH / 2 };
          return (
            <Text key={mark} type="caption" color="ink3" style={[styles.markWords, place]}>
              {moneyText({ amount: mark, currency })}
            </Text>
          );
        })}
      </View>
      {typed !== null && (
        <Text type="footnote" color="ink3" style={styles.hint}>
          {`Any whole amount up to ${moneyText({ amount: HIGHEST_TRIP_BUDGET, currency })}. Empty means Not set.`}
        </Text>
      )}
    </View>
  );
}

const MARK_WIDTH = 64;

const styles = StyleSheet.create({
  row: {
    paddingTop: space.s16,
    paddingBottom: space.s12,
  },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s12,
  },
  label: {
    flex: 1,
  },
  input: {
    width: 96,
    padding: 0,
    color: colors.ink,
    textAlign: 'right',
    // The caret is the sign of focus here, so the browser's own ring goes.
    outlineStyle: 'solid',
    outlineWidth: 0,
  },
  touch: {
    height: slider.row,
    justifyContent: 'center',
  },
  track: {
    height: slider.track,
    borderRadius: radius.capsule,
    backgroundColor: colors.ink,
    opacity: 0.4,
  },
  fill: {
    position: 'absolute',
    left: 0,
    height: slider.track,
    borderRadius: radius.capsule,
    backgroundColor: colors.tide2,
  },
  lockedFill: {
    backgroundColor: colors.ink3,
  },
  notch: {
    position: 'absolute',
    width: slider.notch,
    height: slider.track,
    marginLeft: -slider.notch / 2,
    backgroundColor: colors.s1,
  },
  mark: {
    position: 'absolute',
    ...slider.mark,
    marginLeft: -slider.mark.width / 2,
    backgroundColor: colors.ink3,
  },
  knobPlace: {
    position: 'absolute',
    width: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  halo: {
    position: 'absolute',
    width: size.touch,
    height: size.touch,
    borderRadius: radius.capsule,
    backgroundColor: colors.plate,
  },
  knob: {
    width: slider.knob,
    height: slider.knob,
    borderRadius: radius.capsule,
    backgroundColor: colors.white,
  },
  heldKnob: {
    width: slider.knobHeld,
    height: slider.knobHeld,
  },
  marks: {
    height: 16,
  },
  hint: {
    marginTop: space.s12,
  },
  markWords: {
    position: 'absolute',
    width: MARK_WIDTH,
    textAlign: 'center',
  },
  firstMark: {
    left: 0,
    textAlign: 'left',
  },
  lastMark: {
    right: 0,
    textAlign: 'right',
  },
});
