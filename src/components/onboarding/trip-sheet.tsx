import { ArrowsMerge } from 'phosphor-react-native/src/icons/ArrowsMerge';
import { ArrowsSplit } from 'phosphor-react-native/src/icons/ArrowsSplit';
import { Trash } from 'phosphor-react-native/src/icons/Trash';
import { useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Row, RowGroup, RowList } from '@/components/ui/row';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { sheet, size, space } from '@/constants/layout';
import { firstDay, lastDay, merge, nameOf, photosOf, split, splitDays, stopsOf, type FoundTrip } from '@/lib/photo-import/trips';

import { howMany, shortDay, tripDates } from './words';

type TripSheetProps = {
  /** The trip to change. It stays while the sheet slides away */
  trip: FoundTrip | null;
  visible: boolean;
  /** Oldest first */
  trips: FoundTrip[];
  onChange: (trips: FoundTrip[]) => void;
  onClose: () => void;
};

/** 1.18: merge a trip with the one beside it, split it at a day, or remove it. */
export function TripSheet({ trip, visible, trips, onChange, onClose }: TripSheetProps) {
  return (
    <Sheet visible={visible} onClose={onClose} title={trip ? nameOf(trip) : ''}>
      {trip && <Changes key={trip.id} trip={trip} trips={trips} onChange={onChange} onClose={onClose} />}
    </Sheet>
  );
}

function Changes({ trip, trips, onChange, onClose }: Omit<TripSheetProps, 'visible' | 'trip'> & { trip: FoundTrip }) {
  const { height } = useWindowDimensions();
  const [splitting, setSplitting] = useState(false);
  const beside = nearestTo(trip, trips);
  const days = splitDays(trip);
  const icon = { size: size.icon, color: colors.ink };

  const apply = (next: FoundTrip[]) => {
    onChange(next);
    onClose();
  };

  if (splitting) {
    return (
      <View style={styles.content}>
        <Text type="subhead" color="ink2" style={styles.inset}>
          Which day does the second trip start?
        </Text>
        <ScrollView style={{ maxHeight: height / 2 }}>
          <RowGroup style={styles.group}>
            {days.map((day) => (
              <Row
                key={day}
                title={shortDay(day)}
                subtitle={trip.days.find((each) => each.day === day)?.city?.name}
                onPress={() => apply(split(trips, trip, day))}
              />
            ))}
          </RowGroup>
        </ScrollView>
        <Button kind="text" label="Keep it as one trip" onPress={() => setSplitting(false)} />
      </View>
    );
  }

  return (
    <View style={styles.content}>
      <Text type="subhead" color="ink2" style={[styles.inset, styles.dates]}>
        {`${tripDates(firstDay(trip), lastDay(trip))} · ${howMany(photosOf(trip), 'photo')}`}
      </Text>
      <ScrollView style={{ maxHeight: height / 3 }}>
        <RowList style={styles.inset}>
          {stopsOf(trip).map(({ city, days: length }) => (
            <Row key={city.id} title={city.name} subtitle={howMany(length, 'day')} />
          ))}
        </RowList>
      </ScrollView>
      <RowGroup style={styles.group}>
        {beside && (
          <Row
            leading={<ArrowsMerge {...icon} />}
            title={`Merge with ${nameOf(beside)}`}
            onPress={() => {
              const [before, after] = trips.indexOf(beside) < trips.indexOf(trip) ? [beside, trip] : [trip, beside];
              apply(merge(trips, before, after));
            }}
          />
        )}
        {days.length > 0 && (
          <Row leading={<ArrowsSplit {...icon} />} title="Split into two trips" onPress={() => setSplitting(true)} />
        )}
        <Row
          leading={<Trash size={size.icon} color={colors.red} />}
          title="Remove this trip"
          destructive
          onPress={() => apply(trips.filter((each) => each !== trip))}
        />
      </RowGroup>
    </View>
  );
}

/** Whichever trip next to this one is closer in time. */
function nearestTo(trip: FoundTrip, trips: FoundTrip[]): FoundTrip | null {
  const at = trips.indexOf(trip);
  const [before, after] = [trips[at - 1], trips[at + 1]];
  if (!before || !after) return before ?? after ?? null;
  const since = Date.parse(firstDay(trip)) - Date.parse(lastDay(before));
  const until = Date.parse(firstDay(after)) - Date.parse(lastDay(trip));
  return since <= until ? before : after;
}

const styles = StyleSheet.create({
  content: {
    gap: space.s12,
  },
  inset: {
    paddingHorizontal: sheet.titleInset,
  },
  dates: {
    marginTop: -space.s12,
  },
  group: {
    backgroundColor: colors.fill,
  },
});
