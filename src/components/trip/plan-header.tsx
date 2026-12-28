import { ScrollView, StyleSheet, View } from 'react-native';

import { weekdayShort } from '@/components/trip/words';
import { dayTab } from '@/components/trip/sizes';
import { Avatars } from '@/components/trips/avatars';
import { countdownTo, counted, fullDates, joined, spokenDay } from '@/components/trips/words';
import { PressScale } from '@/components/ui/press-scale';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { radius, screenMargin, size, space } from '@/constants/layout';
import type { Day, Trip } from '@/lib/shapes';

/** The trip's name, when it is and who is going (4.4). */
export function PlanTitle({ trip, onPeople }: { trip: Trip; onPeople: () => void }) {
  const { name, startsOn, endsOn, members } = trip;
  return (
    <View style={styles.title}>
      <View style={styles.words}>
        <Text type="title1" accessibilityRole="header" numberOfLines={1}>
          {name}
        </Text>
        <Text type="subhead" color="ink2">
          {startsOn && endsOn ? joined(fullDates(startsOn, endsOn), countdownTo(startsOn, endsOn)) : 'No dates yet'}
        </Text>
      </View>
      <PressScale
        accessibilityLabel={`People, ${counted(members.length, 'person', 'people')} going`}
        hitSlop={size.touch / 4}
        onPress={onPeople}>
        <Avatars people={members} size="large" />
      </PressScale>
    </View>
  );
}

type DayTabsProps = { days: Day[]; selected: Day; onSelect: (day: Day) => void };

/** One tab for each day. A long trip's days slide sideways. */
export function DayTabs({ days, selected, onSelect }: DayTabsProps) {
  return (
    <ScrollView
      horizontal
      alwaysBounceHorizontal={false}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.days}>
      {days.map((day) => {
        const isOn = day === selected;
        return (
          <PressScale
            key={day}
            accessibilityRole="tab"
            accessibilityLabel={spokenDay(day)}
            aria-selected={isOn}
            onPress={() => onSelect(day)}
            style={[styles.day, isOn && styles.selected]}>
            <Text type="caption" color={isOn ? 'bg' : 'ink2'}>
              {weekdayShort(day)}
            </Text>
            <Text type="headline" color={isOn ? 'bg' : 'ink'}>
              {Number(day.slice(8))}
            </Text>
          </PressScale>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  title: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s12,
    paddingHorizontal: screenMargin,
    paddingBottom: space.s4,
  },
  words: {
    flex: 1,
  },
  days: {
    flexGrow: 1,
    gap: dayTab.gap,
    paddingHorizontal: screenMargin,
    paddingTop: space.s8,
    paddingBottom: space.s12,
  },
  day: {
    flex: 1,
    minWidth: dayTab.minWidth,
    minHeight: dayTab.height,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.field,
    backgroundColor: colors.line,
  },
  selected: {
    backgroundColor: colors.ink,
  },
});
