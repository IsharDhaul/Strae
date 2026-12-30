// Places someone has lived, found in their photos or added by hand. Not in the mock: made from the
// parts the trip review uses. The answers are saved on this phone and nowhere else (PRD rule 20).

import { impactAsync, ImpactFeedbackStyle } from 'expo-haptics';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { RowList } from '@/components/ui/row';
import { Text } from '@/components/ui/text';
import { size, space } from '@/constants/layout';
import { useEntry } from '@/hooks/use-entry';
import { MOST_OTHER_HOMES, setOtherHomes } from '@/lib/home';
import type { Homes, OtherHome } from '@/lib/homes';
import type { LivedPlace } from '@/lib/photo-import/lived';

import { LivedSheet } from './lived-sheet';
import { Step } from './step';
import { Tick } from './tick';
import { monthOf } from './words';

type Asked = OtherHome & { key: number; isOn: boolean; isOften: boolean };

type LivedStepProps = {
  homes: Homes;
  /** Found in the photos just now. The ones in `homes` were already confirmed */
  found: LivedPlace[];
  onDone: (others: OtherHome[]) => void;
};

/** Only one place besides home can be where they live now. The newest answer wins. */
const withOneCurrent = (places: Asked[], chosen: Asked) =>
  places.map((each) =>
    each.key !== chosen.key && chosen.isOn && chosen.to === null && each.to === null ? { ...each, isOn: false } : each,
  );

export function LivedStep({ homes, found, onDone }: LivedStepProps) {
  const { account } = useEntry();
  const [places, setPlaces] = useState(() => firstAnswers(homes, found));
  const [open, setOpen] = useState<Asked | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const kept = places.filter(({ isOn }) => isOn);

  const edit = (place: Asked | null) => {
    setOpen(place);
    setIsOpen(true);
  };

  const finish = async () => {
    if (!account) return;
    setWorking(true);
    setProblem(null);
    const others = kept.map(({ city, from, to }) => ({ city, from, to }));
    try {
      await setOtherHomes(account.id, others);
      onDone(others);
    } catch (error) {
      console.warn('The places lived in could not be saved', error);
      setProblem('That didn’t save. Try again.');
      setWorking(false);
    }
  };

  return (
    <Step
      title={questionFor(places)}
      message="Everyday life there isn’t a trip, and trips start from where you lived then. This stays on this iPhone, and only you see it."
      done={0.94}
      canGoBack={false}
      problem={problem}
      footer={<Button label="Continue" working={working} onPress={() => void finish()} />}>
      <RowList style={styles.places}>
        {places.map((place) => {
          const when = whenLived(place);
          return (
            <View key={place.key} style={styles.row}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${place.city.name}, ${when}`}
                accessibilityHint="Changes the city or the dates"
                onPress={() => edit(place)}
                style={[styles.words, !place.isOn && styles.off]}>
                <Text type="headline">{place.city.name}</Text>
                <Text type="subhead" color="ink2">
                  {when}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: place.isOn }}
                accessibilityLabel={`${place.to === null ? 'I live' : 'I lived'} in ${place.city.name}`}
                hitSlop={space.s12}
                onPress={() => {
                  if (Platform.OS !== 'web') void impactAsync(ImpactFeedbackStyle.Light);
                  const next = { ...place, isOn: !place.isOn };
                  setPlaces(withOneCurrent(places.map((each) => (each === place ? next : each)), next));
                }}>
                <Tick isOn={place.isOn} />
              </Pressable>
            </View>
          );
        })}
      </RowList>
      {places.length < MOST_OTHER_HOMES && (
        <Button
          kind="text"
          label={places.length === 0 ? 'Add a place' : 'Add another place'}
          onPress={() => edit(null)}
          style={styles.add}
        />
      )}
      <LivedSheet
        // A fresh form for each place, and for each new one.
        key={open?.key ?? `new-${places.length}`}
        place={open}
        main={homes.main}
        visible={isOpen}
        onClose={() => setIsOpen(false)}
        onSave={(changed) => {
          const next = { ...changed, key: open?.key ?? Math.max(0, ...places.map(({ key }) => key)) + 1, isOn: true, isOften: false };
          setOpen(next);
          setPlaces(withOneCurrent(open ? places.map((each) => (each.key === open.key ? next : each)) : [...places, next], next));
          setIsOpen(false);
        }}
        onRemove={() => {
          setPlaces(places.filter(({ key }) => key !== open?.key));
          setIsOpen(false);
        }}
      />
    </Step>
  );
}

function firstAnswers(homes: Homes, found: LivedPlace[]): Asked[] {
  let hasSecond = homes.others.some(({ to }) => to === null);
  const known = homes.others.map((home) => ({ ...home, isOn: true, isOften: false }));
  const asked = found.map(({ city, from, to, why }) => {
    // Somewhere they only keep going back to is a question, not an answer.
    const isOn = why === 'lived' && (to !== null || !hasSecond);
    if (isOn && to === null) hasSecond = true;
    return { city, from, to, isOn, isOften: why === 'often' };
  });
  return [...known, ...asked].map((place, key) => ({ ...place, key }));
}

function questionFor(places: Asked[]): string {
  if (places.length === 0) return 'Where else have you lived?';
  if (places.length > 1) return 'Did you live in these places?';
  const [{ city, to }] = places;
  return to === null ? `Do you live in ${city.name} too?` : `Did you live in ${city.name}?`;
}

/** "About Aug 2018 to Jun 2022" */
function whenLived({ from, to, isOften }: Asked): string {
  if (isOften) return 'You go back often. A second home?';
  if (to === null) return from === null ? 'You live here now' : `Since about ${monthOf(from)}`;
  return from === null ? `Until about ${monthOf(to)}` : `About ${monthOf(from)} to ${monthOf(to)}`;
}

const styles = StyleSheet.create({
  places: {
    marginTop: space.s16,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s12,
    minHeight: size.row,
  },
  words: {
    flex: 1,
    justifyContent: 'center',
    minHeight: size.row,
    paddingVertical: space.s8,
  },
  off: {
    opacity: 0.5,
  },
  add: {
    alignSelf: 'flex-start',
    marginTop: space.s8,
  },
});
