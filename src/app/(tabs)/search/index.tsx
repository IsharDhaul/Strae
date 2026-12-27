import { router, useIsFocused } from 'expo-router';
import { MagnifyingGlass } from 'phosphor-react-native/src/icons/MagnifyingGlass';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { failureWords } from '@/components/clip/words';
import { nameOf, pageOf } from '@/components/place/subject';
import { RecentRows } from '@/components/search/recent-rows';
import { LoadingResults, NothingFound, Results } from '@/components/search/search-results';
import { isEmpty, LoadingStart, loadStart, SearchStartSections } from '@/components/search/search-start';
import { searchField, sectionTop } from '@/components/search/sizes';
import { useRecents, type Recent } from '@/components/search/use-recents';
import { useSearch } from '@/components/search/use-search';
import { NewTripSheet, type Start } from '@/components/trips/new-trip-sheet';
import { Shade } from '@/components/trips/photo';
import { titleCollapse, titleTop } from '@/components/trips/sizes';
import { useLoad, whatHappened } from '@/components/trips/use-load';
import { PressScale } from '@/components/ui/press-scale';
import { FailedState } from '@/components/ui/states';
import { Text } from '@/components/ui/text';
import { ProfileButton, TopBar } from '@/components/ui/top-bar';
import { colors } from '@/constants/colors';
import { textStyles } from '@/constants/fonts';
import { dock, radius, screenMargin, size, space } from '@/constants/layout';
import { timings } from '@/constants/motion';
import { useEntry } from '@/hooks/use-entry';
import { prepareNames } from '@/lib/cities/names';
import { search } from '@/lib/data/search';

/** Search (mock 3.1), and typing over it (3.2 and 3.3). */
export default function SearchScreen() {
  const { top } = useSafeAreaInsets();
  const isFocused = useIsFocused();
  const { account } = useEntry();
  const { data, error, reload } = useLoad(loadStart);
  const { recents, addRecent } = useRecents(account?.id ?? null);
  const [isScrolled, setIsScrolled] = useState(false);
  /** Null while nobody is searching */
  const [text, setText] = useState<string | null>(null);
  const [newTrip, setNewTrip] = useState<Start | null>(null);
  const afterNewTrip = useRef<(() => void) | null>(null);

  // Ready before the first letter is typed.
  useEffect(prepareNames, []);

  const openRecent = (recent: Recent) => {
    addRecent(recent);
    if (recent.kind === 'words') setText(recent.words);
    else if (recent.kind === 'person') router.push({ pathname: '/creator/[creator]', params: { creator: recent.id } });
    else router.push({ pathname: '/place/[place]', params: { place: recent.id } });
  };

  let content: ReactNode;
  if (data === null) {
    content = error ? (
      <View style={styles.message}>
        <FailedState
          title="This page didn’t load"
          message={whatHappened(error, 'Your saved places are safe.')}
          onRetry={() => void reload()}
        />
      </View>
    ) : (
      <LoadingStart />
    );
  } else if (isEmpty(data)) {
    content = (
      <View style={styles.message}>
        <Text type="title1" accessibilityRole="header">
          Nothing saved yet
        </Text>
        <Text color="ink2" style={styles.emptyLine}>
          What people save this week shows up here, with places your friends loved.
        </Text>
      </View>
    );
  } else {
    content = (
      <SearchStartSections
        page={data}
        onOpen={addRecent}
        onPlan={(want) => setNewTrip({ from: 'want-to-go', id: want.id })}
      />
    );
  }

  return (
    <View style={styles.screen}>
      <View style={styles.screen} aria-hidden={text !== null}>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingTop: top + size.navButton }]}
          onScroll={(event) => setIsScrolled(event.nativeEvent.contentOffset.y > titleCollapse)}
          scrollEventThrottle={16}>
          <Text type="largeTitle" accessibilityRole="header" style={styles.title}>
            Search
          </Text>
          <Pressable
            accessibilityRole="search"
            accessibilityLabel="Search places, people, clips"
            onPress={() => setText('')}
            style={styles.field}>
            <MagnifyingGlass size={searchField.icon} color={colors.ink3} />
            <Text color="ink3">Places, people, clips</Text>
          </Pressable>
          {recents.length > 0 && (
            <View style={styles.recents}>
              <RecentRows recents={recents} onPress={openRecent} />
            </View>
          )}
          {content}
        </ScrollView>
        <View style={styles.bar}>
          {isScrolled && (
            <>
              <Shade from="top" color="bg" opacity={1} />
              <View style={[styles.smallTitle, { top }]}>
                <Text type="headline">Search</Text>
              </View>
            </>
          )}
          <TopBar alignToContent right={<ProfileButton />} />
        </View>
      </View>

      {text !== null && (
        <Animated.View
          entering={FadeIn.duration(timings.fade * 1000)}
          exiting={FadeOut.duration(timings.fade * 1000)}
          style={styles.typing}>
          <Typing text={text} onText={setText} recents={recents} onRecent={openRecent} onOpen={addRecent} onCancel={() => setText(null)} />
        </Animated.View>
      )}

      <NewTripSheet
        start={isFocused ? newTrip : null}
        onClose={() => setNewTrip(null)}
        onClosed={() => {
          const next = afterNewTrip.current;
          afterNewTrip.current = null;
          next?.();
        }}
        onSaved={(tripId, opensTrip) => {
          afterNewTrip.current = () => {
            router.navigate('/trips');
            if (opensTrip) router.push({ pathname: '/trips/[trip]', params: { trip: tripId } });
          };
          setNewTrip(null);
        }}
      />
    </View>
  );
}

type TypingProps = {
  text: string;
  onText: (text: string) => void;
  recents: Recent[];
  onRecent: (recent: Recent) => void;
  onOpen: (recent: Recent) => void;
  onCancel: () => void;
};

function Typing({ text, onText, recents, onRecent, onOpen, onCancel }: TypingProps) {
  const { top } = useSafeAreaInsets();
  const { words, places, answer, error, retry } = useSearch(text);
  const people = answer?.results.people ?? [];
  const clips = answer?.results.clips ?? [];

  /** Goes straight to the page when the name leads to one, and otherwise shows what it finds. */
  const pickSuggestion = async (name: string) => {
    onText(name);
    try {
      const { places } = await search(name);
      const what = places.find((place) => nameOf(place.what) === name)?.what;
      if (!what) return;
      const { href, remember } = pageOf(what);
      remember();
      onOpen({ kind: 'page', id: href.params.place, name });
      router.push(href);
    } catch (failure) {
      // The field now holds the name, so the search under it says what went wrong.
      console.warn('The suggested place did not open', failure);
    }
  };

  let content: ReactNode;
  if (words === '') {
    content = <RecentRows recents={recents} onPress={onRecent} />;
  } else if (error) {
    // Cities and countries are on the phone, so they still show with no connection.
    content = (
      <>
        {places.length > 0 && <Results places={places} people={[]} clips={[]} words={words} onOpen={onOpen} />}
        <View style={styles.message}>
          <FailedState
            title={places.length > 0 ? 'The rest didn’t load' : 'Search didn’t load'}
            message={failureWords(error, 'search.', 'Nothing of yours is lost.')}
            onRetry={retry}
          />
        </View>
      </>
    );
  } else if (places.length > 0 || people.length + clips.length > 0) {
    content = <Results places={places} people={people} clips={clips} words={words} onOpen={onOpen} />;
  } else if (!answer || answer.words !== words) {
    content = <LoadingResults />;
  } else {
    content = (
      <NothingFound
        words={answer.words}
        didYouMean={answer.results.didYouMean}
        onPick={(name) => void pickSuggestion(name)}
      />
    );
  }

  return (
    <View style={[styles.screen, { paddingTop: top + space.s4 }]}>
      <View style={styles.typingBar}>
        <View style={[styles.field, styles.typingField]}>
          <MagnifyingGlass size={searchField.icon} color={colors.ink} />
          <TextInput
            accessibilityLabel="Search places, people, clips"
            autoCapitalize="none"
            autoCorrect={false}
            autoFocus
            clearButtonMode="while-editing"
            enterKeyHint="search"
            onChangeText={onText}
            onSubmitEditing={() => words !== '' && onOpen({ kind: 'words', words })}
            placeholder="Places, people, clips"
            placeholderTextColor={colors.ink3}
            selectionColor={colors.tide}
            style={[textStyles.body, styles.input]}
            value={text}
          />
        </View>
        <PressScale accessibilityLabel="Cancel" hitSlop={space.s12} onPress={onCancel}>
          <Text>Cancel</Text>
        </PressScale>
      </View>
      <ScrollView
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.results}>
        {content}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    paddingHorizontal: screenMargin,
    // The last row can scroll clear of the dock.
    paddingBottom: dock.bottom + dock.height + space.s24,
  },
  title: {
    paddingVertical: titleTop,
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: searchField.gap,
    minHeight: searchField.height,
    paddingHorizontal: searchField.padding,
    borderRadius: radius.capsule,
    backgroundColor: colors.s2,
  },
  recents: {
    marginTop: space.s8,
  },
  message: {
    marginTop: sectionTop,
  },
  emptyLine: {
    marginTop: space.s12,
  },
  bar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    pointerEvents: 'box-none',
  },
  smallTitle: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: size.navButton,
    alignItems: 'center',
    justifyContent: 'center',
    pointerEvents: 'none',
  },
  typing: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.bg,
  },
  typingBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s12,
    paddingHorizontal: screenMargin,
  },
  typingField: {
    flex: 1,
  },
  input: {
    flex: 1,
    // A set line height pushes typed text off centre on iPhone.
    lineHeight: undefined,
    paddingVertical: space.s8,
    color: colors.ink,
  },
  results: {
    paddingHorizontal: screenMargin,
    paddingBottom: dock.bottom + dock.height + space.s24,
  },
});
