import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { MagnifyingGlass } from 'phosphor-react-native/src/icons/MagnifyingGlass';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { useDrafts, type Draft } from '@/components/post/drafts';
import { LoadedEditor } from '@/components/post/loaded-editor';
import { PostHeader } from '@/components/post/post-header';
import { clock } from '@/components/post/words';
import { FailedState } from '@/components/ui/states';
import { Row, RowList } from '@/components/ui/row';
import { Text } from '@/components/ui/text';
import { BackButton } from '@/components/ui/top-bar';
import { colors } from '@/constants/colors';
import { textStyles } from '@/constants/fonts';
import { radius, screenMargin, size, space } from '@/constants/layout';
import { search } from '@/lib/data/search';
import type { CityOrPlace, Place } from '@/lib/shapes';

const TYPING_PAUSE_MS = 250;

/** "Search, then mark the second it appears" (mock 6.5). Also finds the city, which has no second. */
export default function FindScreen() {
  const { drafts, update } = useDrafts();
  const { clip, what } = useLocalSearchParams<{ clip: string; what: 'city' | 'place' }>();
  const [place, setPlace] = useState<Place | null>(null);
  const draft = drafts[Number(clip)];
  if (!draft) return <Redirect href="/post" />;

  if (place) return <MarkSecond draft={draft} place={place} />;

  const choose = (found: CityOrPlace) => {
    if (found.kind === 'place') {
      setPlace(found.place);
      return;
    }
    update(draft.video.id, {
      city: found.city,
      // A place in the old city can't be in this clip any more.
      places: draft.places.filter((entry) => entry.place.city.id === found.city.id),
    });
    router.back();
  };

  return <Search kind={what} draft={draft} onChoose={choose} />;
}

type Results = { kind: 'none' } | { kind: 'failed' } | { kind: 'found'; text: string; items: CityOrPlace[] };

type SearchProps = { kind: 'city' | 'place'; draft: Draft; onChoose: (found: CityOrPlace) => void };

function Search({ kind, draft, onChoose }: SearchProps) {
  const [text, setText] = useState('');
  const [tries, setTries] = useState(0);
  const [results, setResults] = useState<Results>({ kind: 'none' });
  const wanted = text.trim();
  // A clip is in one city, so once that is known only its places are offered.
  const cityId = kind === 'place' ? (draft.city?.id ?? null) : null;

  useEffect(() => {
    if (wanted === '') return;
    let current = true;
    const timer = setTimeout(() => {
      search(wanted, cityId).then(
        ({ places }) => {
          const items = places.map((row) => row.what).filter((found): found is CityOrPlace => found.kind === kind);
          if (current) setResults({ kind: 'found', text: wanted, items });
        },
        (error) => {
          console.warn('Search failed', error);
          if (current) setResults({ kind: 'failed' });
        },
      );
    }, TYPING_PAUSE_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [wanted, cityId, kind, tries]);

  return (
    <View style={styles.screen}>
      <PostHeader
        left={<BackButton />}
        title={kind === 'city' ? 'Where' : 'Add a place'}
        subtitle={kind === 'place' && draft.city ? `In ${draft.city.name}` : undefined}
      />
      <View style={styles.field}>
        <MagnifyingGlass size={size.iconSmall} color={colors.ink3} />
        <TextInput
          autoFocus
          accessibilityLabel={kind === 'city' ? 'Search cities' : 'Search places'}
          value={text}
          onChangeText={setText}
          autoCorrect={false}
          returnKeyType="search"
          placeholder={kind === 'city' ? 'Search cities' : 'Search places'}
          placeholderTextColor={colors.ink3}
          selectionColor={colors.tide}
          style={styles.input}
        />
      </View>
      {wanted !== '' && (
        <ScrollView
          automaticallyAdjustKeyboardInsets
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.results}>
          {results.kind === 'failed' && (
            <FailedState
              title="Search didn’t work"
              message="The connection may have dropped. Your clip is safe."
              onRetry={() => setTries(tries + 1)}
            />
          )}
          {results.kind === 'found' && results.items.length === 0 && (
            <Text color="ink2">
              Nothing found for “{results.text}”. Check the spelling.
            </Text>
          )}
          {results.kind === 'found' && (
            <RowList>
              {results.items.map((found) =>
                found.kind === 'city' ? (
                  <Row
                    key={found.city.id}
                    title={found.city.name}
                    subtitle={[found.city.region, found.city.country]
                      .filter((part) => part && part !== found.city.name)
                      .join(', ')}
                    onPress={() => onChoose(found)}
                  />
                ) : (
                  <Row
                    key={found.place.id}
                    title={found.place.name}
                    subtitle={[found.place.neighborhood, found.place.city.name].filter(Boolean).join(', ')}
                    onPress={() => onChoose(found)}
                  />
                ),
              )}
            </RowList>
          )}
        </ScrollView>
      )}
    </View>
  );
}

function MarkSecond({ draft, place }: { draft: Draft; place: Place }) {
  const { update } = useDrafts();
  const { video, start, end, places } = draft;
  const [second, setSecond] = useState(start);

  const add = () => {
    const others = places.filter((entry) => entry.place.id !== place.id);
    update(video.id, {
      city: draft.city ?? place.city,
      places: [...others, { place, second }].sort((a, b) => a.second - b.second),
    });
    router.back();
  };

  return (
    <View style={styles.screen}>
      <PostHeader left={<BackButton />} title={place.name} action={{ label: 'Add', onPress: add }} />
      <LoadedEditor
        video={video}
        range={{ start, end }}
        moment={{ label: `When ${place.name} appears`, second, onChange: setSecond }}
      />
      <Text type="subhead" color="ink2" style={styles.hint}>
        Appears at {clock(second - start)}. Drag to where you first see it.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s8,
    minHeight: size.touch,
    marginTop: space.s12,
    marginHorizontal: screenMargin,
    paddingHorizontal: space.s16,
    borderRadius: radius.capsule,
    backgroundColor: colors.s2,
  },
  input: {
    ...textStyles.body,
    // A fixed line height pushes one-line text off centre in an iOS field.
    lineHeight: undefined,
    flex: 1,
    minHeight: size.touch,
    padding: 0,
    color: colors.ink,
    // Both, or a browser draws its own ring.
    outlineStyle: 'solid',
    outlineWidth: 0,
  },
  results: {
    paddingTop: space.s12,
    paddingBottom: space.s40,
    paddingHorizontal: screenMargin,
  },
  hint: {
    marginTop: space.s12,
    marginBottom: space.s40,
    paddingHorizontal: screenMargin,
  },
});
