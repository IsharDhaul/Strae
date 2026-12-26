import { BookmarkSimple } from 'phosphor-react-native/src/icons/BookmarkSimple';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { SheetNote, SheetRow, SheetRows } from '@/components/clip/clip-sheet';
import { Thumbnail } from '@/components/clip/thumbnail';
import { useLoaded } from '@/components/clip/use-loaded';
import { describe, failureWords, formatSecond } from '@/components/clip/words';
import { PressScale } from '@/components/ui/press-scale';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { size, space } from '@/constants/layout';
import { addWantToGo, getWantToGo, removeWantToGo } from '@/lib/data/trips';
import type { Clip, Place, WantToGo } from '@/lib/shapes';

type PlacesListProps = {
  clip: Clip;
  onOpen: (place: Place) => void;
};

/** Every place the clip shows, with the second it appears. The bookmark saves one to Want to go. */
export function PlacesList({ clip, onOpen }: PlacesListProps) {
  const { data: saved, error, retry, setData } = useLoaded(getWantToGo);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  if (clip.places.length === 0) return <SheetNote>Nobody has named the places in this clip yet.</SheetNote>;

  const entryFor = (place: Place) => saved?.find(({ what }) => what.kind === 'place' && what.place.id === place.id);

  const toggle = async (place: Place) => {
    const entry = entryFor(place);
    setSavingId(place.id);
    setProblem(null);
    try {
      let next: WantToGo[];
      if (entry) {
        await removeWantToGo(entry.id);
        next = (saved ?? []).filter(({ id }) => id !== entry.id);
      } else {
        next = [await addWantToGo({ kind: 'place', place }, { kind: 'clip', clipId: clip.id }), ...(saved ?? [])];
      }
      setData(next);
    } catch (failure) {
      setProblem(failureWords(failure, 'save places.', entry ? 'It is still saved.' : 'It wasn’t saved.'));
    } finally {
      setSavingId(null);
    }
  };

  return (
    <View>
      <SheetRows>
        {clip.places.map(({ place, atSecond }) => {
          const isSaved = entryFor(place) !== undefined;
          return (
            <SheetRow
              key={place.id}
              title={place.name}
              subtitle={describe(place)}
              detail={formatSecond(atSecond)}
              leading={<Thumbnail photo={place.photo} />}
              onPress={() => onOpen(place)}
              trailing={
                <PressScale
                  accessibilityLabel={`${isSaved ? 'Remove' : 'Save'} ${place.name}`}
                  aria-selected={isSaved}
                  // Until we know what is saved, a tap could do the opposite of what it says.
                  disabled={savingId !== null || (!saved && !error)}
                  onPress={() => (error ? retry() : void toggle(place))}
                  style={styles.bookmark}>
                  <BookmarkSimple size={size.icon} color={colors.ink2} weight={isSaved ? 'fill' : 'regular'} />
                </PressScale>
              }
            />
          );
        })}
      </SheetRows>
      {(problem !== null || error !== null) && (
        <Text type="footnote" color="red" accessibilityRole="alert" style={styles.problem}>
          {problem ?? failureWords(error, 'save places.', 'Your saved places didn’t load. Tap a bookmark to try again.')}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bookmark: {
    width: size.touch,
    height: size.touch,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -space.s12,
  },
  problem: {
    marginTop: space.s12,
  },
});
