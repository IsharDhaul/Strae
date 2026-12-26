import { Pressable, StyleSheet, View } from 'react-native';

import { month as sizes } from '@/components/trips/sizes';
import { monthAfter, spokenDay, weekdayLetters, weekdayOf } from '@/components/trips/words';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { disabledOpacity, radius, size } from '@/constants/layout';
import { daysOf } from '@/lib/dates';
import type { Day, Month, TripDates } from '@/lib/shapes';

type MonthGridProps = {
  month: Month;
  /** Drawn as one bone capsule each */
  ranges: TripDates[];
  /** Makes the days something to press */
  onPressDay?: (day: Day) => void;
  /** Days before this are dimmed and can't be pressed */
  firstDay?: Day;
};

/** One month, Monday first. Used by the calendar and by "When" on a new trip. */
export function MonthGrid({ month, ranges, onPressDay, firstDay }: MonthGridProps) {
  const start = `${month}-01`;
  // The day before the next month starts.
  const end = new Date(Date.parse(`${monthAfter(month, 1)}-01`) - 1).toISOString().slice(0, 10);
  const cells: (Day | null)[] = [...Array<null>(weekdayOf(start)).fill(null), ...daysOf(start, end)];
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, index) => cells.slice(index * 7, index * 7 + 7));

  const renderDay = (day: Day | null, column: number) => {
    if (day === null) return <View key={`empty-${column}`} style={styles.cell} />;

    const range = ranges.find(({ startsOn, endsOn }) => startsOn <= day && day <= endsOn);
    const isFirst = range !== undefined && (day === range.startsOn || column === 0);
    const isLast = range !== undefined && (day === range.endsOn || column === 6);
    const isPast = firstDay !== undefined && day < firstDay;
    const style = [
      styles.cell,
      range && styles.inRange,
      range && !isFirst && styles.divided,
      isFirst && styles.first,
      isLast && styles.last,
      isPast && styles.past,
    ];
    const number = (
      <Text type={range ? 'headline' : 'body'} color={range ? 'bg' : 'ink'}>
        {Number(day.slice(8))}
      </Text>
    );

    if (!onPressDay) {
      return (
        <View key={day} style={style}>
          {number}
        </View>
      );
    }
    return (
      <Pressable
        key={day}
        accessibilityRole="button"
        accessibilityLabel={spokenDay(day)}
        aria-selected={range !== undefined}
        disabled={isPast}
        onPress={() => onPressDay(day)}
        style={style}>
        {number}
      </Pressable>
    );
  };

  return (
    <View style={styles.grid}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.week}>
        {weekdayLetters.map((letter, index) => (
          <View key={index} style={styles.weekday}>
            <Text type="caption" color="ink3">
              {letter}
            </Text>
          </View>
        ))}
      </View>
      {weeks.map((week, index) => (
        <View key={index} style={styles.week}>
          {week.map(renderDay)}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    marginHorizontal: -sizes.outset,
  },
  week: {
    flexDirection: 'row',
  },
  weekday: {
    flex: 1,
    height: sizes.weekday,
    alignItems: 'center',
  },
  cell: {
    flex: 1,
    height: sizes.day,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inRange: {
    backgroundColor: colors.ink,
  },
  divided: {
    borderLeftWidth: size.hairline,
    borderLeftColor: colors.ink3,
  },
  first: {
    borderTopLeftRadius: radius.capsule,
    borderBottomLeftRadius: radius.capsule,
  },
  last: {
    borderTopRightRadius: radius.capsule,
    borderBottomRightRadius: radius.capsule,
  },
  past: {
    opacity: disabledOpacity,
  },
});
