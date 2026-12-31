import { ArrowsMerge } from 'phosphor-react-native/src/icons/ArrowsMerge';
import { ArrowsSplit } from 'phosphor-react-native/src/icons/ArrowsSplit';
import { PencilSimple } from 'phosphor-react-native/src/icons/PencilSimple';
import { Trash } from 'phosphor-react-native/src/icons/Trash';
import { useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { PressScale } from '@/components/ui/press-scale';
import { Row, RowGroup, RowList } from '@/components/ui/row';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { sheet, size, space } from '@/constants/layout';
import type { City } from '@/lib/cities';
import { homesAt, isNearAny, type Homes } from '@/lib/homes';
import {
  firstDay,
  lastDay,
  merge,
  nameOf,
  photosOf,
  renameStop,
  split,
  splitDays,
  stopsOf,
  type FoundTrip,
} from '@/lib/photo-import/trips';

import { CitySearch } from './city-search';
import { howMany, shortDay, tooNearHome, tripDates } from './words';

type TripSheetProps = {
  /** The trip to change. It stays while the sheet slides away */
  trip: FoundTrip | null;
  visible: boolean;
  /** Oldest first */
  trips: FoundTrip[];
  homes: Homes | null;
  onChange: (trips: FoundTrip[]) => void;
  onClose: () => void;
};

const renameShare = 0.72;

/** 1.18: put a city right, merge a trip with the one beside it, split it at a day, or remove it. */
export function TripSheet({ trip, visible, trips, homes, onChange, onClose }: TripSheetProps) {
  return (
    <Sheet visible={visible} onClose={onClose} title={trip ? nameOf(trip) : ''}>
      {trip && <Changes key={trip.id} trip={trip} trips={trips} homes={homes} onChange={onChange} onClose={onClose} />}
    </Sheet>
  );
}

function Changes({ trip, trips, homes, onChange, onClose }: Omit<TripSheetProps, 'visible' | 'trip'> & { trip: FoundTrip }) {
  const { height } = useWindowDimensions();
  const [splitting, setSplitting] = useState(false);
  const [renaming, setRenaming] = useState<City | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const beside = nearestTo(trip, trips);
  const days = splitDays(trip);
  const icon = { size: size.icon, color: colors.ink };

  const apply = (next: FoundTrip[]) => {
    onChange(next);
    onClose();
  };

  if (renaming) {
    const finish = () => {
      setRenaming(null);
      setNote(null);
    };
    return (
      // Tall, so the keyboard never covers the field, and what it finds scrolls above the keys.
      <ScrollView
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
        style={{ height: height * renameShare }}>
        <View style={styles.inset}>
          <Text type="subhead" color="ink2">
            {`Which city was it, if not ${renaming.name}?`}
          </Text>
          <CitySearch
            onPick={(city) => {
              if (homes && isNearAny(homesAt(homes, firstDay(trip).slice(0, 7)), city)) {
                setNote(tooNearHome(city.name));
                return;
              }
              onChange(renameStop(trips, trip, renaming, city));
              finish();
            }}
          />
          {note && (
            <Text type="footnote" color="ink2" accessibilityLiveRegion="polite" style={styles.note}>
              {note}
            </Text>
          )}
        </View>
        <Button kind="text" label={`Keep ${renaming.name}`} onPress={finish} />
      </ScrollView>
    );
  }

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
            <Row
              key={city.id}
              title={city.name}
              subtitle={howMany(length, 'day')}
              trailing={
                <PressScale
                  accessibilityLabel={`Change ${city.name}`}
                  hitSlop={(size.touch - size.iconSmall) / 2}
                  onPress={() => setRenaming(city)}>
                  <PencilSimple size={size.iconSmall} color={colors.ink2} />
                </PressScale>
              }
            />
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
  note: {
    marginTop: space.s8,
  },
  group: {
    backgroundColor: colors.fill,
  },
});
