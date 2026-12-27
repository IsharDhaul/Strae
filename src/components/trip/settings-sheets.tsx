// What opens from Name, Dates and Starts from in Trip settings. The mock doesn't draw these: they are
// New trip's own fields (4.14) on the shared sheet.

import { useState, type ReactNode } from 'react';
import { StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CityField, DatePicker } from '@/components/trips/new-trip-sheet';
import { field, sheetTop } from '@/components/trips/sizes';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { sheet, size, space } from '@/constants/layout';
import type { Trip, TripChanges } from '@/lib/shapes';

export type SettingsField = 'name' | 'dates' | 'starts-from';

/** The database allows this many letters. */
const LONGEST_NAME = 80;

type SettingsSheetProps = {
  /** Null keeps it closed */
  open: SettingsField | null;
  trip: Trip;
  onClose: () => void;
  onChange: (changes: TripChanges) => void;
};

export function SettingsSheet({ open, trip, onClose, onChange }: SettingsSheetProps) {
  // Kept while the sheet slides away, so it doesn't empty on the way out.
  const [shown, setShown] = useState(open);
  if (open && open !== shown) setShown(open);
  const save = (changes: TripChanges) => {
    onChange(changes);
    onClose();
  };
  const { startsOn, endsOn } = trip;

  switch (shown) {
    case 'name':
      return (
        <Sheet visible={open !== null} title="Name" edgeToEdge onClose={onClose}>
          <Tall>
            <NameField name={trip.name} onSave={(name) => save({ name })} />
          </Tall>
        </Sheet>
      );
    case 'dates':
      return (
        <Sheet visible={open !== null} title="Dates" onClose={onClose}>
          <DatePicker dates={startsOn && endsOn ? { startsOn, endsOn } : null} onPick={(dates) => save({ dates })} />
        </Sheet>
      );
    case 'starts-from':
      return (
        <Sheet visible={open !== null} title="Starts from" edgeToEdge onClose={onClose}>
          <Tall>
            <CityField
              label="Starting from"
              isStart
              onPick={({ startsFrom }) =>
                save({ startsFrom: startsFrom.kind === 'home' ? startsFrom : { kind: 'city', cityId: startsFrom.city.id } })
              }
            />
          </Tall>
        </Sheet>
      );
    case null:
      return null;
  }
}

/** As tall as New trip, so the keyboard never covers the field. */
function Tall({ children }: { children: ReactNode }) {
  const { height } = useWindowDimensions();
  const { top } = useSafeAreaInsets();
  const minHeight =
    height - Math.max(top, space.s20) - sheetTop - sheet.paddingTop - sheet.close - space.s12 - sheet.paddingBottom;
  return <View style={{ minHeight }}>{children}</View>;
}

function NameField({ name, onSave }: { name: string; onSave: (name: string) => void }) {
  const [text, setText] = useState(name);
  const wanted = text.trim();
  const save = () => {
    if (wanted !== '') onSave(wanted);
  };
  return (
    <>
      <View style={styles.field}>
        <Text type="footnote" color="ink3">
          Name
        </Text>
        <TextInput
          accessibilityLabel="Name"
          autoFocus
          maxLength={LONGEST_NAME}
          onChangeText={setText}
          onSubmitEditing={save}
          returnKeyType="done"
          selectionColor={colors.tide}
          style={[field.value, styles.input]}
          value={text}
        />
      </View>
      <Button label="Save" disabled={wanted === '' || wanted === name} onPress={save} style={styles.save} />
    </>
  );
}

const styles = StyleSheet.create({
  field: {
    paddingVertical: field.padding,
    borderBottomWidth: size.hairline,
    borderBottomColor: colors.line,
  },
  input: {
    padding: 0,
    color: colors.ink,
    // The caret is the sign of focus here, so the browser's own ring goes.
    outlineStyle: 'solid',
    outlineWidth: 0,
  },
  save: {
    marginTop: space.s24,
  },
});
