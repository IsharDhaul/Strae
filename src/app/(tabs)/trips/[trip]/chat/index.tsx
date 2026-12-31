import { router, useLocalSearchParams } from 'expo-router';
import { MapTrifold } from 'phosphor-react-native/src/icons/MapTrifold';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AddPlaceSheet } from '@/components/chat/add-place-sheet';
import { QuietLine, Said, SharedClip, Unsent, Words } from '@/components/chat/bubbles';
import { ChatShapes } from '@/components/chat/chat-shapes';
import { Composer } from '@/components/chat/composer';
import { NotificationAsk, NotificationsOff } from '@/components/chat/notification-ask';
import { composer, headerFade } from '@/components/chat/sizes';
import { SuggestionCard } from '@/components/chat/suggestion-card';
import { toLines, type Line } from '@/components/chat/thread';
import { useChat } from '@/components/chat/use-chat';
import { useNotifications } from '@/components/chat/use-notifications';
import { VoteCard } from '@/components/chat/vote-card';
import { VoteSheet } from '@/components/chat/vote-sheet';
import { placeFinder } from '@/components/chat/words';
import { lightTap, successTap } from '@/components/clip/haptics';
import { Toast, useToast } from '@/components/clip/toast';
import { useTrip } from '@/components/trip/use-trip';
import { Shade } from '@/components/trips/photo';
import { toDataError, whatHappened } from '@/components/trips/use-load';
import { NavButton } from '@/components/ui/nav-button';
import { EmptyState, FailedState } from '@/components/ui/states';
import { Text } from '@/components/ui/text';
import { BackButton, TopBar } from '@/components/ui/top-bar';
import { colors } from '@/constants/colors';
import { screenMargin, size, space } from '@/constants/layout';
import type { Clip, Place } from '@/lib/shapes';

/** The hours left on a vote are read again this often. */
const CLOCK_MS = 30 * 1000;
/** A sheet can't open on iOS while the screen under it is still sliding in. */
const SCREEN_LANDS_MS = 500;

/** A trip's chat, where the plan is decided (4.10 to 4.13, 8.1, 8.2, 9.10, 9.11, 11.12 and 11.13). */
export default function TripChatScreen() {
  // `add` opens Add a place straight away, from the button on the plan.
  const { trip: tripId, add } = useLocalSearchParams<{ trip: string; add?: string }>();
  const { top, bottom } = useSafeAreaInsets();
  const { toast, showToast } = useToast();
  const { source: tripSource, trip, myId, error: tripError, reload: reloadTrip } = useTrip(tripId);
  // A passed vote changes the plan, and the card names the stop it comes before.
  const onPassed = useCallback(() => void reloadTrip(), [reloadTrip]);
  const chat = useChat(tripId, tripSource.getMyId, onPassed);
  const { choice, ask } = useNotifications(!tripSource.isSample);
  const now = useNow();

  const [isAddOpen, setIsAddOpen] = useState(false);
  // Kept while the sheet slides away, so it doesn't empty on the way out.
  const [openVoteId, setOpenVoteId] = useState<string | null>(null);
  const [isVoteOpen, setIsVoteOpen] = useState(false);

  const isGroup = (trip?.members.length ?? 0) > 1;
  const { items, outgoing, passed } = chat;
  const lines = useMemo(
    () => toLines({ items: items ?? [], outgoing, passed, myId, asks: choice === 'not-asked' }),
    [items, outgoing, passed, myId, choice],
  );
  const votes = (items ?? []).flatMap((item) => (item.kind === 'vote' ? [item.vote] : []));
  const openVote = votes.find(({ id }) => id === openVoteId);
  const whereItIs = placeFinder(trip, votes);

  const wantsAdd = add !== undefined && trip !== null;
  useEffect(() => {
    if (!wantsAdd) return;
    const timer = setTimeout(() => {
      setIsAddOpen(true);
      // So coming back to this screen doesn't open it again.
      router.setParams({ add: undefined });
    }, SCREEN_LANDS_MS);
    return () => clearTimeout(timer);
  }, [wantsAdd]);

  const openAdd = () => {
    if (trip) setIsAddOpen(true);
    else showToast({ text: tripError ? 'That needs a connection' : 'The trip is still loading' });
  };

  const addPlace = async (place: Place, clipId: string | null): Promise<string | null> => {
    try {
      const change = await chat.source.addPlaces(tripId, [place.id], clipId);
      setIsAddOpen(false);
      if (change.kind === 'done') {
        showToast({ text: `${place.name} is in the trip’s ideas`, worked: true });
      } else if (change.votes.length === 0) {
        showToast({ text: `${place.name} is already on the trip` });
      } else {
        successTap();
        showToast({ text: `Vote started in ${trip?.name ?? 'the trip'}`, worked: true });
      }
      void chat.reload();
      void reloadTrip();
      return null;
    } catch (failure) {
      const problem = toDataError(failure);
      // Until the planner exists (C8), a trip with only you on it can't take a place once it has a plan.
      if (problem.reason === 'not-allowed' && !isGroup) return 'Adding to a plan that is already built isn’t ready yet.';
      return whatHappened(problem, `${place.name} wasn’t added.`);
    }
  };

  const putToVote = async (chatItemId: string, placeIds: string[]) => {
    try {
      const opened = await chat.source.voteOnSuggestion(tripId, chatItemId, placeIds);
      successTap();
      showToast({ text: `${opened.length > 1 ? 'Votes' : 'Vote'} started in ${trip?.name ?? 'the trip'}`, worked: true });
    } catch (failure) {
      showToast({ text: whatHappened(toDataError(failure), 'Check the chat for any vote that did start.') });
    }
    // Also after a failure: the first of two may have gone through.
    await chat.reload();
  };

  const openClip = (clip: Clip) => {
    const place = clip.places[0]?.place.id;
    if (!place) return undefined;
    return () => router.push({ pathname: '/trips/[trip]/clip', params: { trip: tripId, place, clip: clip.id } });
  };

  const renderLine = ({ item: line }: { item: Line }) => {
    switch (line.kind) {
      case 'quiet':
        return <QuietLine text={line.text} />;
      case 'ask':
        return <NotificationAsk onContinue={ask} />;
      case 'unsent':
        return <Unsent message={line.message} onRetry={() => chat.tryAgain(line.message.id)} />;
      case 'said':
        return (
          <Said from={line.item.from} isMine={line.isMine} isFirst={line.isFirst} isLast={line.isLast}>
            {line.item.kind === 'message' ? (
              <Words text={line.item.text} isMine={line.isMine} />
            ) : (
              <SharedClip clip={line.item.clip} isMine={line.isMine} onOpen={openClip(line.item.clip)} />
            )}
          </Said>
        );
      case 'vote':
        return (
          <VoteCard
            vote={line.vote}
            trip={trip}
            myId={myId}
            now={now}
            sent={chat.answers[line.vote.id]}
            onOpen={() => {
              setOpenVoteId(line.vote.id);
              setIsVoteOpen(true);
            }}
            onAnswer={(answer) => {
              lightTap();
              void chat.answer(line.vote, answer).then((problem) => {
                if (problem?.reason === 'expired') showToast({ text: 'That vote had already closed' });
                // A yes shows in the bars and may pass the vote. A no can look like nothing happened.
                if (problem === null && answer === 'no') showToast({ text: 'Your no is counted', worked: true });
              });
            }}
          />
        );
      case 'suggestion':
        return (
          <SuggestionCard item={line.item} whereItIs={whereItIs} onVote={(placeIds) => putToVote(line.item.id, placeIds)} />
        );
    }
  };

  const underHeader = top + size.navButton + space.s8;
  const showsBanner = choice === 'off' && isGroup;

  return (
    <View style={styles.screen}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        // The room kept for the home indicator is not needed above a keyboard.
        keyboardVerticalOffset={-bottom}
        style={styles.screen}>
        {items === null && chat.error ? (
          <View style={[styles.failed, { paddingTop: underHeader + space.s56 }]}>
            <FailedState
              title="The chat didn’t load"
              message={whatHappened(chat.error, 'Everything said in it is safe.')}
              onRetry={() => {
                void chat.reload();
                void reloadTrip();
              }}
            />
          </View>
        ) : items === null ? (
          <View style={[styles.screen, { paddingTop: underHeader }]}>
            <ChatShapes />
          </View>
        ) : lines.length === 0 ? (
          <View style={[styles.screen, { paddingTop: underHeader }]}>
            <EmptyState
              title="Nothing said yet"
              message={isGroup ? 'Messages and votes show up here.' : 'Messages and votes show up here once someone joins.'}
              action={{ label: 'Add a place', onPress: openAdd }}
            />
          </View>
        ) : (
          <FlatList
            // Upside down, so it opens at the newest and older lines load above without a jump.
            inverted
            data={lines}
            keyExtractor={({ id }) => id}
            renderItem={renderLine}
            onEndReached={chat.loadOlder}
            keyboardDismissMode="interactive"
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[
              styles.thread,
              { paddingTop: composer.above, paddingBottom: underHeader + (showsBanner ? space.s56 + space.s16 : 0) },
            ]}
            style={styles.screen}
          />
        )}
        <Composer bottomSpace={bottom + composer.below} onSend={(text) => void chat.send(text)} onAdd={openAdd} />
      </KeyboardAvoidingView>

      <View style={styles.header}>
        <View style={[styles.fade, { height: top + size.navButton + headerFade }]}>
          <Shade from="top" color="bg" opacity={1} />
        </View>
        <TopBar
          left={<BackButton />}
          right={
            <NavButton
              label="Plan"
              icon={<MapTrifold size={size.iconSmall} color={colors.ink} />}
              // Back to the plan if it is under this screen, and not a second one on top.
              onPress={() => router.dismissTo({ pathname: '/trips/[trip]', params: { trip: tripId } })}
            />
          }
        />
        {trip && (
          <View accessible accessibilityRole="header" style={[styles.title, { top }]}>
            <Text type="headline" numberOfLines={1}>
              {trip.name}
            </Text>
            <Text type="caption" color="ink2">
              {isGroup ? `${trip.members.length} going` : 'Just you'}
            </Text>
          </View>
        )}
        {showsBanner && (
          <View style={styles.banner}>
            <NotificationsOff />
          </View>
        )}
      </View>

      {trip && (
        <AddPlaceSheet
          visible={isAddOpen}
          tripId={tripId}
          trip={trip}
          myId={myId}
          source={chat.source}
          whereItIs={whereItIs}
          onClose={() => setIsAddOpen(false)}
          onClosed={() => {}}
          onAdd={addPlace}
        />
      )}
      {openVote && (
        <VoteSheet
          visible={isVoteOpen}
          vote={openVote}
          myId={myId}
          now={now}
          onClose={() => setIsVoteOpen(false)}
          onClosed={() => setOpenVoteId(null)}
        />
      )}
      <Toast toast={toast} />
    </View>
  );
}

function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), CLOCK_MS);
    return () => clearInterval(timer);
  }, []);
  return now;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  // Upside down too: this keeps a short chat at the top of the screen.
  thread: {
    flexGrow: 1,
    justifyContent: 'flex-end',
  },
  failed: {
    flex: 1,
    paddingHorizontal: screenMargin + space.s8,
  },
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    pointerEvents: 'box-none',
  },
  fade: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    pointerEvents: 'none',
  },
  title: {
    position: 'absolute',
    left: size.navButton + space.s24,
    right: size.navButton + space.s24,
    height: size.navButton,
    alignItems: 'center',
    justifyContent: 'center',
    pointerEvents: 'none',
  },
  banner: {
    marginTop: space.s8,
  },
});
