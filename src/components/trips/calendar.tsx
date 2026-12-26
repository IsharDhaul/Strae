import { CaretLeft } from 'phosphor-react-native/src/icons/CaretLeft';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MonthGrid } from '@/components/trips/month-grid';
import { rowPadding, titleTop } from '@/components/trips/sizes';
import { TripLine } from '@/components/trips/trip-rows';
import { counted, datesInMonth, joined, laterMonthTitle, monthOf, monthTitle } from '@/components/trips/words';
import { NavButton } from '@/components/ui/nav-button';
import { RowList } from '@/components/ui/row';
import { Text } from '@/components/ui/text';
import { TopBar } from '@/components/ui/top-bar';
import { colors } from '@/constants/colors';
import { screenMargin, size, space } from '@/constants/layout';
import { today } from '@/lib/dates';
import type { Month, TripDates, TripSummary } from '@/lib/shapes';

type DatedTrip = { trip: TripSummary; dates: TripDates };

type CalendarProps = {
  visible: boolean;
  trips: TripSummary[];
  onClose: () => void;
  onOpenTrip: (tripId: string) => void;
};

/**
 * Trips by month (mock 4.3): the first month with one in full, then the later ones as lists. A Modal
 * and not a route, because the mock has no dock here and only an overlay can cover it from this folder.
 */
export function Calendar({ visible, trips, onClose, onOpenTrip }: CalendarProps) {
  const { bottom } = useSafeAreaInsets();
  const dated = trips.flatMap((trip): DatedTrip[] =>
    trip.startsOn !== null && trip.endsOn !== null
      ? [{ trip, dates: { startsOn: trip.startsOn, endsOn: trip.endsOn } }]
      : [],
  );
  // getTrips answers soonest first, so the months come out in order.
  const months = [...new Set(dated.map(({ dates }) => monthOf(dates.startsOn)))];
  const first = months[0] ?? monthOf(today());

  const listOf = (month: Month) => (
    <RowList>
      {dated
        .filter(({ dates }) => monthOf(dates.startsOn) === month)
        .map(({ trip, dates }) => (
          <TripLine
            key={trip.id}
            photo={trip.destination.photo}
            title={trip.name}
            subtitle={joined(
              datesInMonth(dates.startsOn, dates.endsOn),
              trip.members.length < 2 ? 'just you' : counted(trip.members.length, 'going', 'going'),
            )}
            onPress={() => onOpenTrip(trip.id)}
          />
        ))}
    </RowList>
  );

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.screen}>
        <TopBar
          left={
            <NavButton
              label="Back"
              icon={<CaretLeft size={size.iconSmall} color={colors.ink} weight="bold" />}
              onPress={onClose}
            />
          }
        />
        <ScrollView contentContainerStyle={[styles.content, { paddingBottom: bottom + space.s24 }]}>
          <Text type="largeTitle" accessibilityRole="header" style={styles.title}>
            {monthTitle(first)}
          </Text>
          <MonthGrid month={first} ranges={dated.map(({ dates }) => dates)} />
          <View style={styles.list}>{listOf(first)}</View>
          {months.slice(1).map((month) => (
            <View key={month} style={styles.later}>
              <Text type="title2" accessibilityRole="header" style={styles.laterTitle}>
                {laterMonthTitle(month, first)}
              </Text>
              {listOf(month)}
            </View>
          ))}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    paddingHorizontal: screenMargin,
  },
  title: {
    marginTop: titleTop,
    marginBottom: space.s20,
  },
  list: {
    marginTop: rowPadding,
  },
  later: {
    marginTop: space.s24,
  },
  laterTitle: {
    marginBottom: space.s8,
  },
});
