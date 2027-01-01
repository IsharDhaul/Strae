// Add a place: what the group liked first, then your Want to go, or anything by name (4.13, 11.12).
// On a group trip every add becomes a vote.

import { MagnifyingGlass } from 'phosphor-react-native/src/icons/MagnifyingGlass';
import { PlusCircle } from 'phosphor-react-native/src/icons/PlusCircle';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { ChatSource, LikedPlace } from '@/components/chat/chat-source';
import { addIcon, searchField } from '@/components/chat/sizes';
import { hiddenPlace, likedBy } from '@/components/chat/words';
import { PlaceName } from '@/components/trip/age-label';
import { PlacePhoto } from '@/components/trip/hidden-place';
import { spokenName } from '@/components/trip/words';
import { sheetTop } from '@/components/trips/sizes';
import { toDataError, whatHappened } from '@/components/trips/use-load';
import { Button } from '@/components/ui/button';
import { PressScale } from '@/components/ui/press-scale';
import { RowList } from '@/components/ui/row';
import { Sheet } from '@/components/ui/sheet';
import { LoadingShape, LoadingState } from '@/components/ui/states';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { textStyles } from '@/constants/fonts';
import { radius, sheet, size, space } from '@/constants/layout';
import type { Place, PlaceOr18Plus, Trip } from '@/lib/shapes';

/** Search waits for a pause, so it asks once per word and not once per letter. */
const TYPING_PAUSE_MS = 250;

type AddPlaceSheetProps = {
  visible: boolean;
  /** From the address, which is what finds a sample trip */
  tripId: string;
  trip: Trip;
  myId: string | null;
  source: ChatSource;
  /** Where a place already is on this trip */
  whereItIs: (placeId: string) => string | null;
  onClose: () => void;
  onClosed: () => void;
  /** Resolves to what went wrong, or null once it is added */
  onAdd: (place: Place, clipId: string | null) => Promise<string | null>;
};

export function AddPlaceSheet({ visible, onClose, onClosed, ...rest }: AddPlaceSheetProps) {
  return (
    <Sheet visible={visible} title="Add a place" edgeToEdge onClose={onClose} onClosed={onClosed}>
      <AddPlace {...rest} />
    </Sheet>
  );
}

type Loaded = { liked: LikedPlace[]; wanted: Place[] };

function AddPlace({ tripId, trip, myId, source, whereItIs, onAdd }: Omit<AddPlaceSheetProps, 'visible' | 'onClose' | 'onClosed'>) {
  const { height } = useWindowDimensions();
  const { top, bottom } = useSafeAreaInsets();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loadProblem, setLoadProblem] = useState<string | null>(null);
  const [turn, setTurn] = useState(0);
  const [text, setText] = useState('');
  const [found, setFound] = useState<{ text: string; places: Place[] } | null>(null);
  const [searchFailed, setSearchFailed] = useState(false);
  const [adding, setAdding] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const city = trip.destination;
  const isGroup = trip.members.length > 1;
  const query = text.trim();

  useEffect(() => {
    let isCurrent = true;
    Promise.all([source.getLikedPlaces(tripId), source.getWantToGo()]).then(
      ([liked, wants]) => {
        if (!isCurrent) return;
        const wanted = wants.flatMap(({ what }) => (what.kind === 'place' && what.place.city.id === city.id ? [what.place] : []));
        setLoaded({ liked, wanted });
        setLoadProblem(null);
      },
      (error: unknown) => {
        if (isCurrent) setLoadProblem(whatHappened(toDataError(error), 'You can still search.'));
      },
    );
    return () => {
      isCurrent = false;
    };
  }, [source, tripId, city.id, turn]);

  useEffect(() => {
    if (query === '') return;
    let isCurrent = true;
    const timer = setTimeout(() => {
      source.searchPlaces(query, city.id, tripId).then(
        (places) => {
          if (!isCurrent) return;
          setSearchFailed(false);
          setFound({ text: query, places });
        },
        () => {
          if (isCurrent) setSearchFailed(true);
        },
      );
    }, TYPING_PAUSE_MS);
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [query, source, city.id, tripId]);

  const add = async (place: Place, clipId: string | null) => {
    setAdding(place.id);
    setProblem(null);
    setProblem(await onAdd(place, clipId));
    setAdding(null);
  };
  const row = (place: PlaceOr18Plus, key: string, line: string | null, clipId: string | null = null) => (
    <PlaceRow
      key={key}
      place={place}
      line={line}
      already={place && whereItIs(place.id)}
      isAdding={place !== null && adding === place.id}
      disabled={adding !== null}
      onAdd={() => place && void add(place, clipId)}
    />
  );

  const room = height - Math.max(top, space.s20) - sheetTop - sheet.paddingTop - sheet.close - space.s12 - sheet.paddingBottom;
  return (
    <View style={{ height: room }}>
      <View style={styles.search}>
        <MagnifyingGlass size={searchField.icon} color={colors.ink3} />
        <TextInput
          accessibilityLabel={`Search ${city.name}`}
          autoCorrect={false}
          onChangeText={setText}
          placeholder={`Search ${city.name}`}
          placeholderTextColor={colors.ink3}
          returnKeyType="search"
          selectionColor={colors.tide}
          style={[textStyles.body, styles.input]}
          value={text}
        />
      </View>
      {problem !== null && (
        <Text type="footnote" color="red" accessibilityRole="alert" style={styles.problem}>
          {problem}
        </Text>
      )}
      <ScrollView
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: bottom + space.s24 }}>
        {query !== '' ? (
          <>
            <RowList style={styles.results}>{(found?.places ?? []).map((place) => row(place, place.id, place.description ?? place.neighborhood))}</RowList>
            {searchFailed && <Note text="That didn’t load. Check your connection and type again." isProblem />}
            {!searchFailed && found?.text === query && found.places.length === 0 && (
              <Note text={`Nothing called ${query} in ${city.name}.`} />
            )}
          </>
        ) : (
          <>
            <Heading text={isGroup ? 'From clips the group liked' : 'From clips you liked'} />
            {loaded ? (
              loaded.liked.length > 0 ? (
                <RowList>
                  {loaded.liked.map(({ place, likedBy: people, clips }, index) =>
                    row(place, place?.id ?? `hidden-${index}`, likedBy(people, myId), clips[0]?.clipId ?? null),
                  )}
                </RowList>
              ) : (
                <Text color="ink2" style={styles.nothing}>
                  No {city.name} clips liked yet
                </Text>
              )
            ) : loadProblem !== null ? (
              <View style={styles.failed}>
                <Text color="ink2">{loadProblem}</Text>
                <Button label="Try again" kind="secondary" size="medium" onPress={() => setTurn(turn + 1)} style={styles.retry} />
              </View>
            ) : (
              <Shapes />
            )}
            {loaded && (
              <>
                <Heading text="From your Want to go" />
                {loaded.wanted.length > 0 ? (
                  <RowList>{loaded.wanted.map((place) => row(place, place.id, place.description ?? place.neighborhood))}</RowList>
                ) : (
                  <Text color="ink2" style={styles.nothing}>
                    Nothing saved in {city.name} yet
                  </Text>
                )}
              </>
            )}
          </>
        )}
        <Note
          text={
            isGroup
              ? 'Adding a place starts a vote. It joins the plan when more than half say yes.'
              : 'It’s just you on this trip, so a place is added without a vote.'
          }
        />
      </ScrollView>
    </View>
  );
}

const Heading = ({ text }: { text: string }) => (
  <Text type="headline" accessibilityRole="header" style={styles.heading}>
    {text}
  </Text>
);

const Note = ({ text, isProblem = false }: { text: string; isProblem?: boolean }) => (
  <Text type="footnote" color={isProblem ? 'red' : 'ink3'} style={styles.note}>
    {text}
  </Text>
);

type PlaceRowProps = {
  place: PlaceOr18Plus;
  line: string | null;
  /** Where it already is on this trip, in place of the plus */
  already: string | null;
  isAdding: boolean;
  disabled: boolean;
  onAdd: () => void;
};

function PlaceRow({ place, line, already, isAdding, disabled, onAdd }: PlaceRowProps) {
  const content = (
    <>
      <PlacePhoto place={place} size={size.thumbnail} radius={radius.thumbnail} />
      <View style={styles.words}>
        {place ? <PlaceName place={place} /> : <Text color="ink2">{hiddenPlace}</Text>}
        {line !== null && (
          <Text type="subhead" color="ink2" numberOfLines={2}>
            {line}
          </Text>
        )}
      </View>
    </>
  );
  // Someone under 18 can't put a bar, a club or an 18+ place to a vote, so it has no plus.
  if (!place || place.isNameOnly || already !== null) {
    return (
      <View accessible style={styles.row}>
        {content}
        {already !== null && (
          <Text type="footnote" color="ink3">
            {already}
          </Text>
        )}
      </View>
    );
  }
  return (
    <PressScale
      accessibilityLabel={['Add', spokenName(place), line].filter(Boolean).join(', ')}
      pointerEvents={disabled ? 'none' : 'auto'}
      onPress={onAdd}
      style={styles.row}>
      {content}
      {isAdding ? (
        <ActivityIndicator color={colors.ink} style={styles.adding} />
      ) : (
        <PlusCircle size={addIcon} color={colors.ink3} />
      )}
    </PressScale>
  );
}

function Shapes() {
  return (
    <LoadingState>
      {[0, 1, 2].map((row) => (
        <View key={row} style={styles.row}>
          <LoadingShape width={size.thumbnail} height={size.thumbnail} />
          <View style={[styles.words, styles.shapeWords]}>
            <LoadingShape width="60%" height={14} />
            <LoadingShape width="80%" height={11} />
          </View>
        </View>
      ))}
    </LoadingState>
  );
}

const styles = StyleSheet.create({
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s8,
    minHeight: searchField.height,
    paddingHorizontal: 14,
    borderRadius: radius.capsule,
    backgroundColor: colors.s2,
  },
  input: {
    flex: 1,
    minHeight: searchField.height,
    padding: 0,
    color: colors.ink,
    // The caret is the sign of focus here, so the browser's own ring goes.
    outlineStyle: 'solid',
    outlineWidth: 0,
  },
  problem: {
    paddingTop: space.s12,
  },
  results: {
    paddingTop: space.s8,
  },
  heading: {
    paddingTop: space.s20,
    paddingBottom: space.s8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: size.row,
    paddingVertical: 10,
  },
  words: {
    flex: 1,
  },
  shapeWords: {
    gap: space.s8,
  },
  adding: {
    width: addIcon,
    height: addIcon,
  },
  nothing: {
    paddingVertical: space.s12,
  },
  failed: {
    alignItems: 'flex-start',
    gap: space.s12,
    paddingVertical: space.s8,
  },
  retry: {
    alignSelf: 'flex-start',
  },
  note: {
    paddingTop: space.s20,
  },
});
