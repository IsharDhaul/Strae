// Another day or time for a stop, with no vote. The mock doesn't draw this one: it is made from the
// plan's own day tabs and the shared sheet and button.

import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { DayTabs } from '@/components/trip/plan-header';
import { clock } from '@/components/trip/words';
import { toDataError, whatHappened } from '@/components/trips/use-load';
import { Button } from '@/components/ui/button';
import { PressScale } from '@/components/ui/press-scale';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { radius, sheet, size, space } from '@/constants/layout';
import type { ClockTime, Day, Stop } from '@/lib/shapes';

/** Every half hour from 6:00 to 23:30. */
const TIMES: ClockTime[] = Array.from({ length: 36 }, (_, index) => {
  const minutes = 6 * 60 + index * 30;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${minutes % 60 === 0 ? '00' : '30'}`;
});
const CHIP = 64;

type MoveSheetProps = {
  visible: boolean;
  stop: Stop;
  day: Day;
  days: Day[];
  onClose: () => void;
  onClosed: () => void;
  /** Throws when it can't be moved there */
  onMove: (day: Day, startsAt: ClockTime) => Promise<void>;
};

export function MoveSheet({ visible, stop, day, days, onClose, onClosed, onMove }: MoveSheetProps) {
  const [toDay, setToDay] = useState(day);
  const [time, setTime] = useState(stop.startsAt);
  const [isWorking, setIsWorking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // A stop at 8:45 keeps its own time in the row.
  const times = [...new Set([...TIMES, stop.startsAt])].sort();

  const move = async () => {
    setIsWorking(true);
    setProblem(null);
    try {
      await onMove(toDay, time);
    } catch (error) {
      setProblem(problemOf(error));
    }
    setIsWorking(false);
  };

  return (
    <Sheet visible={visible} title={`Move ${stop.place?.name ?? 'this stop'}`} onClose={onClose} onClosed={onClosed}>
      <View style={styles.bleed}>
        <DayTabs days={days} selected={toDay} onSelect={setToDay} />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentOffset={{ x: Math.max(0, times.indexOf(stop.startsAt) - 1) * (CHIP + space.s8), y: 0 }}
          contentContainerStyle={styles.times}>
          {times.map((option) => {
            const isOn = option === time;
            return (
              <PressScale
                key={option}
                accessibilityLabel={clock(option)}
                aria-selected={isOn}
                onPress={() => setTime(option)}
                style={[styles.time, isOn && styles.selected]}>
                <Text type="subheadStrong" color={isOn ? 'bg' : 'ink'}>
                  {clock(option)}
                </Text>
              </PressScale>
            );
          })}
        </ScrollView>
      </View>
      {problem !== null && (
        <Text type="footnote" color="red" accessibilityRole="alert" style={styles.problem}>
          {problem}
        </Text>
      )}
      <Button
        label="Move"
        disabled={toDay === day && time === stop.startsAt}
        working={isWorking}
        onPress={() => void move()}
        style={styles.button}
      />
    </Sheet>
  );
}

function problemOf(error: unknown): string {
  const failure = toDataError(error);
  switch (failure.reason) {
    case 'does-not-fit':
      return 'It doesn’t fit then: it’s closed, or it runs into another stop. Pick another time.';
    // Until the planner exists (C8), every real trip answers this.
    case 'failed':
      return 'Moving stops isn’t ready yet. This one stays where it was.';
    default:
      return whatHappened(failure, 'The stop stays where it was.');
  }
}

const styles = StyleSheet.create({
  // The tabs bring their own margins.
  bleed: {
    marginHorizontal: -sheet.paddingX,
  },
  times: {
    gap: space.s8,
    paddingHorizontal: sheet.paddingX,
  },
  time: {
    minWidth: CHIP,
    minHeight: size.touch,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.capsule,
    backgroundColor: colors.line,
  },
  selected: {
    backgroundColor: colors.ink,
  },
  problem: {
    marginTop: space.s16,
  },
  button: {
    marginTop: space.s20,
  },
});
