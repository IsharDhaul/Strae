import { Trash } from 'phosphor-react-native/src/icons/Trash';
import { useState } from 'react';
import { ScrollView, StyleSheet, Switch, useWindowDimensions, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Row, RowGroup } from '@/components/ui/row';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { sheet, size, space } from '@/constants/layout';
import type { City } from '@/lib/cities';
import { today } from '@/lib/dates';
import { isNearAny, MILES_AROUND_HOME, type OtherHome } from '@/lib/homes';

import { CitySearch } from './city-search';
import { DateWheel } from './date-wheel';
import { monthOf } from './words';

type LivedSheetProps = {
  /** Null to add one */
  place: OtherHome | null;
  main: City;
  visible: boolean;
  onClose: () => void;
  onSave: (place: OtherHome) => void;
  onRemove: () => void;
};

const searchShare = 0.72;
const earliest = '1940-01-01';

/** One place lived in: which city, and roughly from when to when. Only the months are kept. */
export function LivedSheet({ place, main, visible, onClose, onSave, onRemove }: LivedSheetProps) {
  const { height } = useWindowDimensions();
  const [city, setCity] = useState(place?.city ?? null);
  const [from, setFrom] = useState(place?.from ?? null);
  const [to, setTo] = useState(place?.to ?? null);
  const [isStill, setIsStill] = useState(place !== null && place.to === null);
  const [isSearching, setIsSearching] = useState(place === null);
  const [turning, setTurning] = useState<'from' | 'to' | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const isBackwards = !isStill && from !== null && to !== null && from > to;
  const isReady = city !== null && (isStill || (from !== null && to !== null && !isBackwards));
  const middle = `${(turning === 'from' ? from : to) ?? today().slice(0, 7)}-15`;
  const wheel = turning && (
    <DateWheel
      day={middle > today() ? today() : middle}
      first={earliest}
      last={today()}
      onChange={(day) => (turning === 'from' ? setFrom : setTo)(day.slice(0, 7))}
    />
  );
  const turn = (which: 'from' | 'to') => () => setTurning(turning === which ? null : which);

  return (
    <Sheet visible={visible} onClose={onClose} title={city && !isSearching ? city.name : 'Where did you live?'}>
      {isSearching || !city ? (
        // Tall, so the keyboard never covers the field, and what it finds scrolls above the keys.
        <ScrollView
          automaticallyAdjustKeyboardInsets
          keyboardShouldPersistTaps="handled"
          style={{ height: height * searchShare }}>
          <View style={styles.inset}>
            <CitySearch
              onPick={(next) => {
                if (isNearAny([main], next)) {
                  setNote(`${next.name} is within ${MILES_AROUND_HOME} miles of home, so it’s already covered.`);
                  return;
                }
                setNote(null);
                setCity(next);
                setIsSearching(false);
              }}
            />
            {note && (
              <Text type="footnote" color="ink2" accessibilityLiveRegion="polite" style={styles.note}>
                {note}
              </Text>
            )}
          </View>
        </ScrollView>
      ) : (
        <View style={styles.content}>
          <ScrollView alwaysBounceVertical={false} style={{ maxHeight: height * 0.6 }}>
            <RowGroup style={styles.group}>
              <Row title="City" value={city.name} onPress={() => setIsSearching(true)} />
              <Row
                title="I live there now"
                trailing={
                  <Switch
                    accessibilityLabel="I live there now"
                    value={isStill}
                    onValueChange={(next) => {
                      setIsStill(next);
                      setTurning(null);
                    }}
                    trackColor={{ true: colors.tide2, false: colors.s3 }}
                    thumbColor={colors.white}
                    ios_backgroundColor={colors.s3}
                  />
                }
              />
              {!isStill && <Row title="Moved in" value={from ? monthOf(from) : 'Add'} onPress={turn('from')} />}
              {!isStill && turning === 'from' && wheel}
              {!isStill && <Row title="Moved out" value={to ? monthOf(to) : 'Add'} onPress={turn('to')} />}
              {!isStill && turning === 'to' && wheel}
            </RowGroup>
            <Text type="footnote" color="ink3" style={[styles.inset, styles.note]}>
              {isBackwards
                ? 'Moving out comes before moving in. Check the two dates.'
                : isStill
                  ? 'You can have one home besides your first. Going between the two isn’t a trip.'
                  : 'Roughly is fine. Only the month is kept.'}
            </Text>
          </ScrollView>
          <Button
            label="Save"
            disabled={!isReady}
            onPress={() => onSave({ city, from: isStill ? (place?.from ?? null) : from, to: isStill ? null : to })}
          />
          {place && (
            <RowGroup style={styles.group}>
              <Row
                leading={<Trash size={size.icon} color={colors.red} />}
                title="Remove this place"
                destructive
                onPress={onRemove}
              />
            </RowGroup>
          )}
        </View>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: space.s12,
  },
  inset: {
    paddingHorizontal: sheet.titleInset,
  },
  note: {
    marginTop: space.s8,
  },
  group: {
    backgroundColor: colors.fill,
  },
});
