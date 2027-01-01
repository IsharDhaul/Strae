// Friends (7.3): requests first, then everyone, each with the two numbers the boards are built on.

import { router } from 'expo-router';
import { UserPlus } from 'phosphor-react-native/src/icons/UserPlus';
import { X } from 'phosphor-react-native/src/icons/X';
import { Fragment, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Toast, useToast } from '@/components/clip/toast';
import { failureWords } from '@/components/clip/words';
import type { FriendsSource } from '@/components/friends/data';
import { friendsHref } from '@/components/friends/links';
import { PersonRow } from '@/components/friends/person-row';
import { sampleNames } from '@/components/friends/sample';
import { decline, personRow } from '@/components/friends/sizes';
import { countsLine, firstName, knowsLine } from '@/components/friends/words';
import { SampleSwitch } from '@/components/profile/sample-switch';
import { useLoad, whatHappened } from '@/components/trips/use-load';
import { counted } from '@/components/trips/words';
import { Button } from '@/components/ui/button';
import { NavButton } from '@/components/ui/nav-button';
import { PressScale } from '@/components/ui/press-scale';
import { EmptyState, FailedState, LoadingShape, LoadingState, OfflineNotice } from '@/components/ui/states';
import { Text } from '@/components/ui/text';
import { BackButton, TopBar } from '@/components/ui/top-bar';
import { colors } from '@/constants/colors';
import { radius, screenMargin, size, space } from '@/constants/layout';
import type { Person } from '@/lib/shapes';

export function FriendsList({ source, sample }: { source: FriendsSource; sample: string | null }) {
  const { bottom } = useSafeAreaInsets();
  const { toast, showToast } = useToast();
  const { data, error, reload } = useLoad(source.getFriends);
  const [answering, setAnswering] = useState<string | null>(null);

  const openFind = () => router.push(friendsHref({ view: 'find' }, sample));
  const open = (person: Person) => router.push(friendsHref({ person: person.id }, sample));

  const answer = async (from: Person, accept: boolean) => {
    setAnswering(from.id);
    try {
      await source.answerRequest(from.id, accept);
      await reload();
      if (accept) showToast({ text: `${firstName(from)} is on your boards`, worked: true });
    } catch (failure) {
      showToast({
        text: failureWords(failure, 'answer a request.', accept ? 'The request wasn’t accepted.' : 'The request is still waiting.'),
      });
    }
    setAnswering(null);
  };

  let content: ReactNode;
  if (data === null) {
    content = error ? (
      <View style={styles.failed}>
        <FailedState
          title={error.reason === 'signed-out' ? 'You’re signed out' : 'Your friends didn’t load'}
          message={
            error.reason === 'signed-out'
              ? 'Sign in again to see your friends. Nothing of yours is lost.'
              : whatHappened(error, 'Nothing of yours is lost.')
          }
          onRetry={() => void reload()}
        />
      </View>
    ) : (
      <View style={styles.list}>
        <LoadingState>
          {[0, 1, 2, 3, 4].map((row) => (
            <View key={row} style={styles.loadingRow}>
              <LoadingShape width={size.avatar} height={size.avatar} radius={radius.capsule} />
              <View style={styles.loadingWords}>
                <LoadingShape width="55%" height={space.s16} />
                <LoadingShape width="40%" height={space.s12} />
              </View>
            </View>
          ))}
        </LoadingState>
      </View>
    );
  } else if (data.friends.length === 0 && data.requests.length === 0) {
    content = (
      <EmptyState
        belowTitle
        title="No friends yet"
        message="Friends see each other’s cities, counts and scores, once you both say yes."
        action={{ label: 'Find friends', onPress: openFind }}
      />
    );
  } else {
    const { requests, friends } = data;
    content = (
      <ScrollView contentContainerStyle={[styles.list, { paddingBottom: bottom + space.s40 }]} showsVerticalScrollIndicator={false}>
        {error && <OfflineNotice message={whatHappened(error, 'These are your friends as they were.')} />}
        {requests.length > 0 && (
          <>
            <Text type="footnote" color="ink3" accessibilityRole="header" style={styles.label}>
              {counted(requests.length, 'request')}
            </Text>
            {requests.map(({ from, knows }) => (
              <PersonRow
                key={from.id}
                person={from}
                line={knowsLine(knows)}
                onPress={() => open(from)}
                trailing={
                  <View style={styles.answers}>
                    <Button
                      label="Accept"
                      size="small"
                      accessibilityLabel={`Accept ${from.name}`}
                      working={answering === from.id}
                      disabled={answering !== null && answering !== from.id}
                      onPress={() => void answer(from, true)}
                    />
                    <PressScale
                      accessibilityLabel={`Turn down ${from.name}`}
                      disabled={answering !== null}
                      hitSlop={(size.touch - decline.size) / 2}
                      onPress={() => void answer(from, false)}
                      style={styles.decline}>
                      <X size={decline.icon} color={colors.ink2} weight="bold" />
                    </PressScale>
                  </View>
                }
              />
            ))}
          </>
        )}
        {friends.length > 0 && (
          <>
            <Text type="footnote" color="ink3" accessibilityRole="header" style={styles.label}>
              {counted(friends.length, 'friend')}
            </Text>
            {friends.map((friend, index) => (
              <Fragment key={friend.person.id}>
                {index > 0 && <View style={styles.hairline} />}
                <PersonRow person={friend.person} line={countsLine(friend)} onPress={() => open(friend.person)} />
              </Fragment>
            ))}
          </>
        )}
        {sample && <SampleSwitch names={sampleNames} current={sample} />}
      </ScrollView>
    );
  }

  return (
    <View style={styles.screen}>
      <TopBar
        left={<BackButton />}
        right={
          <NavButton label="Find friends" icon={<UserPlus size={size.iconSmall} color={colors.ink} />} onPress={openFind} />
        }
      />
      <Text type="largeTitle" accessibilityRole="header" style={styles.title}>
        Friends
      </Text>
      {content}
      {sample && (data === null || (data.friends.length === 0 && data.requests.length === 0)) && (
        <View style={[styles.switch, { bottom: bottom + space.s40 }]}>
          <SampleSwitch names={sampleNames} current={sample} />
        </View>
      )}
      <Toast toast={toast} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  title: {
    marginTop: space.s8,
    paddingHorizontal: screenMargin,
  },
  list: {
    paddingHorizontal: screenMargin,
  },
  failed: {
    marginTop: space.s56,
    paddingHorizontal: screenMargin,
  },
  label: {
    marginTop: space.s40,
    marginBottom: space.s8,
  },
  answers: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s12,
  },
  decline: {
    width: decline.size,
    height: decline.size,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.capsule,
    backgroundColor: colors.s2,
  },
  hairline: {
    height: size.hairline,
    backgroundColor: colors.line,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: personRow.gap,
    minHeight: personRow.height,
    marginTop: space.s8,
  },
  loadingWords: {
    flex: 1,
    gap: space.s8,
  },
  switch: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
});
