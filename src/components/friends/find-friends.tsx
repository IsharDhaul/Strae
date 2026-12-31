// Find friends (7.4, 7.5): search, a link, or contacts. Contacts is the third choice and the only one
// that needs a permission, asked from its own row. Search and the link work whatever the answer.
//
// The mock also draws "People your friends know". Phase 1 has no such list (PRD R36 and rule 23).

import { router } from 'expo-router';
import { AddressBook } from 'phosphor-react-native/src/icons/AddressBook';
import { CaretRight } from 'phosphor-react-native/src/icons/CaretRight';
import { Export } from 'phosphor-react-native/src/icons/Export';
import { LinkSimple } from 'phosphor-react-native/src/icons/LinkSimple';
import { MagnifyingGlass } from 'phosphor-react-native/src/icons/MagnifyingGlass';
import { Fragment, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { shareLink } from '@/components/clip/share';
import { Toast, useToast } from '@/components/clip/toast';
import { failureWords, reasonOf } from '@/components/clip/words';
import type { ContactsAnswer } from '@/components/friends/contacts';
import type { FriendsSource } from '@/components/friends/data';
import { friendsHref } from '@/components/friends/links';
import { PersonRow } from '@/components/friends/person-row';
import { searchField, typingPauseMs, waysCard } from '@/components/friends/sizes';
import { firstName } from '@/components/friends/words';
import { useLoaded } from '@/components/clip/use-loaded';
import { Button } from '@/components/ui/button';
import { PressScale } from '@/components/ui/press-scale';
import { Text } from '@/components/ui/text';
import { BackButton, TopBar } from '@/components/ui/top-bar';
import { colors } from '@/constants/colors';
import { textStyles } from '@/constants/fonts';
import { radius, screenMargin, size, space } from '@/constants/layout';
import type { Friends, Person } from '@/lib/shapes';

type Found = { words: string; people: Person[] | null; failed: unknown };
type Contacts = { state: 'idle' } | { state: 'reading' } | { state: 'done'; answer: ContactsAnswer };

export function FindFriends({ source, sample }: { source: FriendsSource; sample: string | null }) {
  const { bottom } = useSafeAreaInsets();
  const { toast, showToast } = useToast();
  const [text, setText] = useState('');
  const [found, setFound] = useState<Found | null>(null);
  const [contacts, setContacts] = useState<Contacts>({ state: 'idle' });
  // Who is already a friend, or asked: read once, then kept up as requests are sent from here.
  const { data: friends, setData: setFriends } = useLoaded(source.getFriends);
  const [sending, setSending] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);

  const words = text.trim();

  useEffect(() => {
    let isCurrent = true;
    source.getMyLink().then(
      ({ url }) => isCurrent && setLink(url),
      (error: unknown) => console.warn('The link could not be read', error),
    );
    return () => {
      isCurrent = false;
    };
  }, [source]);

  useEffect(() => {
    if (words.length < 2) return;
    let isCurrent = true;
    const timer = setTimeout(() => {
      source.findPeople(words).then(
        (people) => isCurrent && setFound({ words, people, failed: null }),
        (failed: unknown) => isCurrent && setFound({ words, people: null, failed }),
      );
    }, typingPauseMs);
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [source, words]);

  const open = (person: Person) => router.push(friendsHref({ person: person.id }, sample));

  const add = async (person: Person) => {
    setSending(person.id);
    try {
      await source.sendRequest(person.id);
      const asked = friends?.requests.some(({ from }) => from.id === person.id) ?? false;
      if (friends) {
        // Asking someone who already asked makes the two friends.
        setFriends(
          asked
            ? {
                ...friends,
                requests: friends.requests.filter(({ from }) => from.id !== person.id),
                friends: [...friends.friends, { person, counts: null }],
              }
            : { ...friends, sent: [person, ...friends.sent] },
        );
      }
      showToast({ text: asked ? `You and ${firstName(person)} are friends` : `Request sent to ${firstName(person)}`, worked: true });
    } catch (failure) {
      showToast({ text: failureWords(failure, 'add a friend.', 'The request wasn’t sent.') });
    }
    setSending(null);
  };

  const checkContacts = async () => {
    setContacts({ state: 'reading' });
    try {
      setContacts({ state: 'done', answer: await source.findInContacts() });
    } catch (failure) {
      setContacts({ state: 'idle' });
      showToast({
        text:
          reasonOf(failure) === 'too-many-tries'
            ? 'Too many numbers checked today. Try again tomorrow.'
            : failureWords(failure, 'check your contacts.', 'Your contacts weren’t checked.'),
      });
    }
  };

  const row = (person: Person) => (
    <PersonRow
      person={person}
      line={`@${person.username}`}
      onPress={() => open(person)}
      trailing={<Standing person={person} friends={friends} sending={sending} onAdd={() => void add(person)} />}
    />
  );
  const rows = (people: Person[]) =>
    people.map((person, index) => (
      <Fragment key={person.id}>
        {index > 0 && <View style={styles.hairline} />}
        {row(person)}
      </Fragment>
    ));

  const isSearching = words.length >= 2;
  const results = isSearching && found?.words === words ? found : null;

  return (
    <View style={styles.screen}>
      <TopBar left={<BackButton />} />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: bottom + space.s40 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        <Text type="largeTitle" accessibilityRole="header">
          Find friends
        </Text>
        <View style={styles.field}>
          <MagnifyingGlass size={searchField.icon} color={colors.ink2} />
          <TextInput
            accessibilityLabel="Name or username"
            autoCapitalize="none"
            autoCorrect={false}
            clearButtonMode="while-editing"
            enterKeyHint="search"
            keyboardAppearance="dark"
            onChangeText={setText}
            placeholder="Name or @username"
            placeholderTextColor={colors.ink3}
            selectionColor={colors.tide}
            style={[textStyles.body, styles.input]}
            value={text}
          />
        </View>

        {isSearching ? (
          <View style={styles.results} accessibilityLiveRegion="polite">
            {results === null ? null : results.people === null ? (
              <Text color="ink2">{failureWords(results.failed, 'find people.', 'The search didn’t work. Try again.')}</Text>
            ) : results.people.length === 0 ? (
              <>
                <Text color="ink2">Nobody by that name.</Text>
                <Text type="footnote" color="ink3" style={styles.hint}>
                  Someone you have no friends in common with is found by their whole username.
                </Text>
              </>
            ) : (
              rows(results.people)
            )}
          </View>
        ) : (
          <>
            <View style={styles.ways}>
              <PressScale
                accessibilityLabel={`Share your link${link ? `, ${link}` : ''}`}
                onPress={() => void shareLink(source.getMyLink(), showToast)}
                style={styles.way}>
                <LinkSimple size={waysCard.icon} color={colors.ink} />
                <View style={styles.grow}>
                  <Text>Share your link</Text>
                  {link !== null && (
                    <Text type="subhead" color="ink2" numberOfLines={1} ellipsizeMode="middle">
                      {link}
                    </Text>
                  )}
                </View>
                <Export size={size.iconSmall} color={colors.ink2} />
              </PressScale>
              <View style={styles.hairline} />
              <PressScale
                accessibilityLabel="From your contacts. Checks numbers on this iPhone. They are not stored"
                disabled={contacts.state === 'reading'}
                onPress={() => void checkContacts()}
                style={styles.way}>
                <AddressBook size={waysCard.icon} color={colors.ink} />
                <View style={styles.grow}>
                  <Text>From your contacts</Text>
                  <Text type="subhead" color="ink2">
                    Checks numbers on this iPhone. They are not stored
                  </Text>
                </View>
                {contacts.state === 'reading' ? (
                  <ActivityIndicator color={colors.ink2} />
                ) : (
                  <CaretRight size={size.chevron} color={colors.ink2} weight="bold" />
                )}
              </PressScale>
            </View>

            {contacts.state === 'done' && (
              <View style={styles.contacts} accessibilityLiveRegion="polite">
                {contacts.answer.kind === 'refused' ? (
                  <>
                    <Text color="ink2">
                      Contacts are off for Strae, so nothing was checked. Search and your link work without them.
                    </Text>
                    <Button
                      label="Open iPhone Settings"
                      kind="secondary"
                      size="medium"
                      onPress={() => void Linking.openSettings()}
                      style={styles.settings}
                    />
                  </>
                ) : (
                  <>
                    <Text type="footnote" color="ink3" accessibilityRole="header" style={styles.label}>
                      {contacts.answer.isPartial ? 'In the contacts you chose' : 'In your contacts'}
                    </Text>
                    {contacts.answer.people.length === 0 ? (
                      <Text color="ink2">Nobody new from your contacts is on Strae yet.</Text>
                    ) : (
                      rows(contacts.answer.people)
                    )}
                  </>
                )}
              </View>
            )}
          </>
        )}
      </ScrollView>
      <Toast toast={toast} />
    </View>
  );
}

type StandingProps = { person: Person; friends: Friends | null; sending: string | null; onAdd: () => void };

/** The end of a row: Add, or where things already stand with this person. */
function Standing({ person, friends, sending, onAdd }: StandingProps) {
  const isFriend = friends?.friends.some((friend) => friend.person.id === person.id) ?? false;
  const isAsked = friends?.sent.some((each) => each.id === person.id) ?? false;
  const askedMe = friends?.requests.some(({ from }) => from.id === person.id) ?? false;
  if (isFriend || isAsked) {
    return (
      <Text type="subhead" color="ink2">
        {isFriend ? 'Friends' : 'Requested'}
      </Text>
    );
  }
  return (
    <Button
      label={askedMe ? 'Accept' : 'Add'}
      accessibilityLabel={`${askedMe ? 'Accept' : 'Add'} ${person.name}`}
      kind={askedMe ? 'primary' : 'secondary'}
      size="small"
      working={sending === person.id}
      disabled={sending !== null && sending !== person.id}
      onPress={onAdd}
    />
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    paddingTop: space.s8,
    paddingHorizontal: screenMargin,
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: searchField.gap,
    height: searchField.height,
    marginTop: space.s16,
    paddingHorizontal: searchField.padding,
    borderRadius: radius.capsule,
    backgroundColor: colors.s2,
  },
  input: {
    flex: 1,
    // A browser gives text fields a width of their own.
    minWidth: 0,
    height: searchField.height,
    padding: 0,
    // iOS sets text with a line height low in its box, so the field centres it by itself.
    lineHeight: undefined,
    color: colors.ink,
    outlineStyle: 'solid',
    outlineWidth: 0,
  },
  results: {
    marginTop: space.s16,
  },
  hint: {
    marginTop: space.s8,
  },
  ways: {
    marginTop: space.s20,
    // The card reaches a little past the text above it, as 7.4 draws it.
    marginHorizontal: -space.s4,
    paddingHorizontal: waysCard.paddingX,
    borderRadius: waysCard.radius,
    backgroundColor: colors.s1,
  },
  way: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: waysCard.gap,
    minHeight: size.row,
    paddingVertical: waysCard.paddingY,
  },
  grow: {
    flex: 1,
  },
  hairline: {
    height: size.hairline,
    backgroundColor: colors.line,
  },
  contacts: {
    marginTop: space.s24,
  },
  label: {
    marginBottom: space.s8,
  },
  settings: {
    alignSelf: 'flex-start',
    marginTop: space.s12,
  },
});
