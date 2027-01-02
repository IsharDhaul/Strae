// Making one card (mock 6.8 to 6.11): pick a style, choose the numbers, then Send it. Both steps
// show the same card, so what is sent is what was looked at. The mock's Send it has three buttons:
// this one has a row for each place a card can go.

import { router } from 'expo-router';
import { CaretLeft } from 'phosphor-react-native/src/icons/CaretLeft';
import { ChatCircle } from 'phosphor-react-native/src/icons/ChatCircle';
import { ChatsCircle } from 'phosphor-react-native/src/icons/ChatsCircle';
import { DownloadSimple } from 'phosphor-react-native/src/icons/DownloadSimple';
import { FilmSlate } from 'phosphor-react-native/src/icons/FilmSlate';
import { FilmStrip } from 'phosphor-react-native/src/icons/FilmStrip';
import { InstagramLogo } from 'phosphor-react-native/src/icons/InstagramLogo';
import { Receipt } from 'phosphor-react-native/src/icons/Receipt';
import { SquaresFour } from 'phosphor-react-native/src/icons/SquaresFour';
import { Ticket } from 'phosphor-react-native/src/icons/Ticket';
import { X } from 'phosphor-react-native/src/icons/X';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Toast, useToast } from '@/components/clip/toast';
import { toDataError, whatHappened } from '@/components/trips/use-load';
import { Button } from '@/components/ui/button';
import { NavButton } from '@/components/ui/nav-button';
import { PressScale } from '@/components/ui/press-scale';
import { Row, RowGroup } from '@/components/ui/row';
import { FailedState, LoadingShape, LoadingState } from '@/components/ui/states';
import { Text } from '@/components/ui/text';
import { TopBar } from '@/components/ui/top-bar';
import { colors } from '@/constants/colors';
import { disabledOpacity, radius, screenMargin, size, space } from '@/constants/layout';
import type { CardNumber, DataError } from '@/lib/shapes';

import { Card, shapeOf, type ShotView, type Subject } from './card';
import type { CardsData, CardsSource } from './data';
import { cardNumbers, designsFor, designWords, missingFor, numbersOn, showsLine, shownNumbers, waysToSend, type Design, type TripDesign, type Way } from './designs';
import { NumbersSheet } from './numbers-sheet';
import type { Picked } from './pick-list';
import { routeOf } from './route';
import { canMakePictures, metaAppId, saveToPhotos, sendInMessage, sendToStory, takePicture, type Outcome } from './sending';
import { editor } from './sizes';
import { tripTitle } from './words';

type Props = { source: CardsSource; data: CardsData; picked: Picked; onBack: () => void };

const styleIcons: Record<TripDesign, ComponentType<{ size: number; color: string }>> = {
  'boarding-pass': Ticket,
  receipt: Receipt,
  'in-four': SquaresFour,
  'title-card': FilmSlate,
  'contact-sheet': FilmStrip,
};

const wayRows: Record<Way, { title: string; icon: ComponentType<{ size: number; color: string }> }> = {
  'instagram-story': { title: 'Instagram story', icon: InstagramLogo },
  message: { title: 'Message', icon: ChatCircle },
  'trip-chat': { title: 'Trip chat', icon: ChatsCircle },
  photos: { title: 'Save to Photos', icon: DownloadSimple },
};

/** Which numbers there is something to print for. */
function knownFor(subject: Subject, showsStartingCity: boolean): CardNumber[] {
  switch (subject.kind) {
    case 'place':
      return [];
    case 'invite':
      return ['friends'];
    case 'globe':
      return subject.globe.counts.daysAway === null ? ['cities'] : ['cities', 'days'];
    case 'trip': {
      const { facts } = subject;
      const { trip } = facts;
      const cities = trip.stops.map(({ city }) => city);
      const known: CardNumber[] = ['cities'];
      if (trip.days !== null) known.push('days');
      if (cities.length > 0 && routeOf(cities, facts.start, showsStartingCity).miles !== null) known.push('miles');
      if (trip.score !== null || trip.stops.some((stop) => stop.score !== null) || facts.places.length > 0) known.push('score');
      if (facts.friends !== null && facts.friends > 0) known.push('friends');
      if (facts.photoCount !== null) known.push('photos');
      if (facts.plan !== null) known.push('plan');
      return known;
    }
  }
}

const titleOf = (picked: Picked): string => {
  switch (picked.kind) {
    case 'trip':
      return picked.trip.name;
    case 'invite':
      return picked.name;
    case 'globe':
      return 'Your globe';
    case 'place':
      return picked.what.kind === 'city' ? picked.what.city.name : picked.what.place.name;
  }
};

export function Maker({ source, data, picked, onBack }: Props) {
  const { top, bottom } = useSafeAreaInsets();
  const window = useWindowDimensions();
  const { toast, showToast } = useToast();
  const shot = useRef<ShotView>(null);

  const [subject, setSubject] = useState<Subject | null>(null);
  const [error, setError] = useState<DataError | null>(null);
  const [turn, setTurn] = useState(0);

  const designs = useMemo(
    () => designsFor(picked.kind === 'trip' ? 'ended-trip' : picked.kind === 'invite' ? 'trip-ahead' : picked.kind),
    [picked.kind],
  );
  const [design, setDesign] = useState<Design>(designs[0]);
  const [ticked, setTicked] = useState<CardNumber[]>([...cardNumbers]);
  const [showsStartingCity, setShowsStartingCity] = useState(false);
  const [step, setStep] = useState<'style' | 'send'>('style');
  const [numbersOpen, setNumbersOpen] = useState(false);
  const [sending, setSending] = useState<Way | null>(null);
  // One record for one card, however many places it is sent to.
  const recorded = useRef<string | null>(null);

  useEffect(() => {
    let isStopped = false;
    const load = async (): Promise<Subject> => {
      switch (picked.kind) {
        case 'trip':
          return { kind: 'trip', facts: await source.tripFacts(picked.trip, data.account.id) };
        case 'invite':
          return { kind: 'invite', facts: await source.inviteFacts(picked.tripId) };
        case 'globe':
          return { kind: 'globe', globe: data.globe };
        case 'place':
          return { kind: 'place', what: picked.what };
      }
    };
    load().then(
      (loaded) => !isStopped && setSubject(loaded),
      (failed: unknown) => !isStopped && setError(toDataError(failed)),
    );
    return () => {
      isStopped = true;
    };
  }, [picked, source, data, turn]);

  const known = subject ? knownFor(subject, showsStartingCity) : [];
  const shown = shownNumbers(design, ticked, known);
  const missing =
    subject?.kind === 'trip'
      ? missingFor(design as TripDesign, { rankedPlaces: subject.facts.places.length, photos: subject.facts.photos.length })
      : null;
  const hasRoute = design === 'boarding-pass' || design === 'receipt';
  const hasChoices = numbersOn(design).length > 0 || hasRoute;
  const ways = waysToSend(design, { isUnder18: data.account.isUnder18, hasMetaAppId: metaAppId !== '' });
  const isPrivateOnly = !ways.includes('photos');

  const send = useCallback(
    async (way: Way) => {
      if (sending) return;
      if (!canMakePictures) {
        showToast({ text: 'Story cards are made on an iPhone. A browser can only show them.' });
        return;
      }
      setSending(way);
      try {
        const uri = await takePicture(shot, design);
        const outcome: Outcome = way === 'photos' ? await saveToPhotos(uri) : way === 'message' ? await sendInMessage(uri) : await sendToStory(uri);
        if (outcome === 'no-access') {
          showToast({ text: 'Strae isn’t allowed to add to your photos. Allow it in Settings, then save again.' });
        } else if (outcome === 'no-instagram') {
          showToast({ text: 'Instagram isn’t on this iPhone. Save the card to Photos instead.' });
        } else if (outcome === 'done') {
          if (way === 'photos') showToast({ text: 'Saved to Photos', worked: true });
          // The record under Cards on the profile. The card is already out, so a record that
          // doesn't save is not the person's problem.
          const made = { pastTripId: picked.kind === 'trip' ? picked.trip.id : null, design, shows: shown, showsStartingCity: hasRoute && showsStartingCity };
          const key = JSON.stringify(made);
          if (recorded.current !== key) {
            recorded.current = key;
            source.save(made).catch((failed: unknown) => {
              recorded.current = null;
              console.warn('The card’s record was not saved', failed);
            });
          }
        }
      } catch (failed) {
        console.error(failed);
        showToast({ text: way === 'photos' ? 'That didn’t save. Nothing was lost: try again.' : 'That didn’t send. Nothing was lost: try again.' });
      } finally {
        setSending(null);
      }
    },
    [design, hasRoute, picked, sending, showToast, shown, showsStartingCity, source],
  );

  // The card is as large as the space lets it be, and never wider than the mock draws it.
  const shape = shapeOf(subject?.kind === 'place' ? 'place' : design);
  const barHeight = top + size.navButton;
  const under = step === 'style' ? (designs.length > 1 ? 210 : 110) : ways.length * size.groupedRow + (isPrivateOnly ? 110 : 70);
  const room = window.height - barHeight - bottom - under - space.s24;
  // The place card is wide, so it takes the screen's width at both steps.
  const widest = step === 'style' && shape.height > shape.width ? window.width * editor.previewShare : window.width - screenMargin * 2;
  const cardWidth = Math.max(120, Math.min(widest, (room * shape.width) / shape.height, shape.width * 1.4));

  const back = () => (step === 'send' ? setStep('style') : onBack());

  return (
    <View style={styles.screen}>
      <View style={[styles.body, { paddingTop: barHeight + space.s12, paddingBottom: bottom + space.s12 }]}>
        {subject === null ? (
          error ? (
            <View style={styles.message}>
              <FailedState
                title="This card didn’t load"
                message={whatHappened(error, 'Nothing of yours is lost.')}
                onRetry={() => {
                  setError(null);
                  setTurn((before) => before + 1);
                }}
              />
            </View>
          ) : (
            <LoadingState>
              <View style={styles.loading}>
                <LoadingShape width={cardWidth} height={(cardWidth * shape.height) / shape.width} radius={radius.card} />
              </View>
            </LoadingState>
          )
        ) : (
          <>
            <View style={styles.card}>
              {missing === null ? (
                <Card
                  subject={subject}
                  design={design}
                  shown={shown}
                  showsStartingCity={showsStartingCity}
                  name={data.account.name}
                  width={cardWidth}
                  radius={step === 'style' ? radius.card : radius.field}
                  shotRef={shot}
                />
              ) : (
                <View style={[styles.missing, { width: cardWidth, height: (cardWidth * shape.height) / shape.width }]}>
                  <Text type="title3">Not for this trip yet</Text>
                  <Text type="subhead" color="ink2">
                    {missing}
                  </Text>
                </View>
              )}
            </View>

            {step === 'style' ? (
              <View style={styles.under}>
                {designs.length > 1 && (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.styles}>
                    {(designs as TripDesign[]).map((each) => {
                      const Icon = styleIcons[each];
                      const isOn = each === design;
                      return (
                        <PressScale
                          key={each}
                          accessibilityRole="radio"
                          accessibilityState={{ selected: isOn }}
                          accessibilityLabel={designWords[each]}
                          onPress={() => setDesign(each)}
                          style={styles.style}>
                          <View style={[styles.tile, isOn && styles.tileOn]}>
                            <Icon size={size.icon} color={isOn ? colors.ink : colors.ink2} />
                          </View>
                          <Text type="caption" color={isOn ? 'ink' : 'ink2'}>
                            {designWords[each]}
                          </Text>
                        </PressScale>
                      );
                    })}
                  </ScrollView>
                )}
                {hasChoices && missing === null && (
                  <View style={styles.shows}>
                    <Text type="subhead" color="ink2" style={styles.grow}>
                      {showsLine(design, shown)}
                    </Text>
                    <Button label="Change" kind="text" size="medium" onPress={() => setNumbersOpen(true)} />
                  </View>
                )}
              </View>
            ) : (
              <View style={styles.ways}>
                <RowGroup>
                  {ways.map((way) => {
                    const { title, icon: Icon } = wayRows[way];
                    // A trip chat holds words, clips and votes. It has nowhere to put a picture yet.
                    const isNotBuilt = way === 'trip-chat';
                    return (
                      <PressScale
                        key={way}
                        accessibilityLabel={isNotBuilt ? `${title}. Trip chats can’t hold pictures yet` : title}
                        disabled={isNotBuilt || sending !== null}
                        onPress={() => void send(way)}
                        style={isNotBuilt && styles.notBuilt}>
                        <Row
                          title={title}
                          subtitle={isNotBuilt ? 'Trip chats can’t hold pictures yet' : undefined}
                          leading={<Icon size={size.icon} color={colors.ink} />}
                          trailing={sending === way ? <ActivityIndicator color={colors.ink} /> : undefined}
                        />
                      </PressScale>
                    );
                  })}
                </RowGroup>
                {isPrivateOnly && (
                  <Text type="footnote" color="ink3" style={styles.note}>
                    Under 18, this card goes to Message or your trip chat only. It can’t be posted to a story or saved.
                  </Text>
                )}
              </View>
            )}
          </>
        )}
      </View>

      <View style={styles.bar}>
        <TopBar
          left={
            <NavButton
              label={step === 'send' ? 'Back' : 'Close'}
              icon={step === 'send' ? <CaretLeft size={size.iconSmall} color={colors.ink} /> : <X size={size.iconSmall} color={colors.ink} />}
              onPress={back}
            />
          }
          right={
            step === 'style' ? (
              <Button label="Next" size="medium" disabled={subject === null || missing !== null} onPress={() => setStep('send')} />
            ) : (
              <Button label="Done" kind="secondary" size="medium" onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))} />
            )
          }
        />
        <View style={[styles.title, { top }]}>
          <Text type="headline" numberOfLines={1} accessibilityRole="header">
            {step === 'send' ? 'Send it' : tripTitle(titleOf(picked))}
          </Text>
        </View>
      </View>

      <NumbersSheet
        visible={numbersOpen}
        onClose={() => setNumbersOpen(false)}
        design={design}
        ticked={ticked}
        known={known}
        onTick={(number, isOn) => setTicked((before) => (isOn ? [...before, number] : before.filter((each) => each !== number)))}
        startingCity={
          hasRoute && subject?.kind === 'trip'
            ? { isOn: showsStartingCity, isKnown: subject.facts.start !== null, onChange: setShowsStartingCity }
            : null
        }
      />
      <Toast toast={toast} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  body: {
    flex: 1,
  },
  bar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    pointerEvents: 'box-none',
  },
  title: {
    position: 'absolute',
    left: 88,
    right: 88,
    height: size.navButton,
    alignItems: 'center',
    justifyContent: 'center',
    pointerEvents: 'none',
  },
  message: {
    paddingTop: space.s40,
    paddingHorizontal: screenMargin,
  },
  loading: {
    alignItems: 'center',
  },
  card: {
    alignItems: 'center',
  },
  missing: {
    justifyContent: 'center',
    gap: space.s8,
    padding: space.s24,
    borderRadius: radius.card,
    backgroundColor: colors.s1,
  },
  under: {
    marginTop: space.s20,
  },
  styles: {
    gap: editor.tileGap,
    paddingHorizontal: screenMargin,
    flexGrow: 1,
    justifyContent: 'center',
  },
  style: {
    alignItems: 'center',
    gap: space.s8,
    minWidth: editor.tile,
  },
  tile: {
    width: editor.tile,
    height: editor.tile,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: editor.tileRadius,
    borderWidth: 1.5,
    borderColor: colors.s1,
    backgroundColor: colors.s1,
  },
  tileOn: {
    borderColor: colors.ink,
  },
  shows: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s12,
    minHeight: size.touch,
    marginTop: space.s12,
    paddingHorizontal: screenMargin,
  },
  grow: {
    flex: 1,
  },
  ways: {
    gap: space.s8,
    marginTop: space.s16,
    paddingHorizontal: screenMargin,
  },
  notBuilt: {
    opacity: disabledOpacity,
  },
  note: {
    paddingHorizontal: space.s4,
  },
});
