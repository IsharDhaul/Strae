// A vote in the chat: one bar per person, the count in words, Yes and No (4.10, 4.12, 9.10). A bar
// or club has two kinds of yes, and someone under 18 is offered one of them (11.13).

import { CheckCircle } from 'phosphor-react-native/src/icons/CheckCircle';
import { MinusCircle } from 'phosphor-react-native/src/icons/MinusCircle';
import { WarningCircle } from 'phosphor-react-native/src/icons/WarningCircle';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { bar, card, resultIcon } from '@/components/chat/sizes';
import type { SentAnswer } from '@/components/chat/use-chat';
import {
  askedBallots,
  askLine,
  closesLine,
  countLine,
  hasPassed,
  hasThreeAnswers,
  hiddenPlace,
  isYes,
  outcomeLine,
  resultLine,
  yesLabel,
} from '@/components/chat/words';
import { PlaceName } from '@/components/trip/age-label';
import { PlacePhoto } from '@/components/trip/hidden-place';
import { spokenName } from '@/components/trip/words';
import { Avatars } from '@/components/trips/avatars';
import { Button } from '@/components/ui/button';
import { PressScale } from '@/components/ui/press-scale';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { radius, navMargin, space } from '@/constants/layout';
import { springConfig, springs, timings } from '@/constants/motion';
import type { Answer, Trip, Vote } from '@/lib/shapes';

type VoteCardProps = {
  vote: Vote;
  trip: Trip | null;
  myId: string | null;
  /** The time, so the hours left count down */
  now: number;
  /** Your answer while it is on its way, or when it didn't arrive */
  sent: SentAnswer | undefined;
  onOpen: () => void;
  onAnswer: (answer: Answer) => void;
};

export function VoteCard({ vote, trip, myId, now, sent, onOpen, onAnswer }: VoteCardProps) {
  const { place, result } = vote;
  const saved = askedBallots(vote, myId);
  const hasFailed = sent?.hasFailed ?? false;
  // Your answer shows at once, and goes back if it didn't arrive.
  const ballots = sent && !hasFailed ? saved.map((ballot) => (ballot.person.id === myId ? { ...ballot, answer: sent.answer } : ballot)) : saved;
  const mine = ballots.find(({ person }) => person.id === myId)?.answer ?? null;
  const isOpen = result === null;
  const yeses = yesesFor(vote);
  const outcome = outcomeLine(vote, trip);
  const inOrder = [...ballots].sort((a, b) => rank[a.answer ?? 'none'] - rank[b.answer ?? 'none']);

  const top = (
    <>
      <PlacePhoto place={place} size={card.photo} radius={card.photoRadius} />
      <View style={styles.words}>
        <Text type="footnote" color="ink3">
          {askLine(vote, myId)}
        </Text>
        {place ? (
          <PlaceName place={place} type="headline" />
        ) : (
          <Text type="headline" color="ink2">
            {hiddenPlace}
          </Text>
        )}
        {place?.description && (
          <Text type="subhead" color="ink2" numberOfLines={2}>
            {place.description}
          </Text>
        )}
      </View>
    </>
  );

  return (
    <View style={styles.card}>
      {place ? (
        <PressScale
          accessibilityLabel={`${askLine(vote, myId)} ${spokenName(place)}. ${isOpen ? countLine(ballots) : resultLine(vote, ballots)}`}
          accessibilityHint="Shows who has voted"
          onPress={onOpen}
          style={styles.top}>
          {top}
        </PressScale>
      ) : (
        <View accessible style={styles.top}>
          {top}
        </View>
      )}

      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.bars}>
        {inOrder.map(({ answer }, index) => (
          <Bar key={index} answer={answer} />
        ))}
      </View>

      {hasFailed && isOpen ? (
        <View accessibilityRole="alert" style={styles.line}>
          <WarningCircle size={resultIcon} color={colors.red} />
          <Text type="subhead" color="red" style={styles.words}>
            Your {sent?.answer === 'no' ? 'no' : 'yes'} didn’t send
          </Text>
          <Button label="Try again" kind="secondary" size="small" onPress={() => sent && onAnswer(sent.answer)} />
        </View>
      ) : (
        <View style={styles.counts}>
          <Text type="footnote" style={styles.count}>
            {isOpen ? countLine(ballots) : resultLine(vote, ballots)}
          </Text>
          {isOpen ? (
            <Text type="footnote" color="ink3">
              {closesLine(vote.closesAt, now)}
            </Text>
          ) : (
            hasPassed(vote) && <Avatars people={ballots.flatMap(({ person, answer }) => (isYes(answer) ? [person] : []))} size="small" on="s1" />
          )}
        </View>
      )}

      {outcome && (
        <View style={styles.line}>
          {hasPassed(vote) ? (
            <CheckCircle size={resultIcon} color={colors.ink} weight="fill" />
          ) : (
            <MinusCircle size={resultIcon} color={colors.ink3} />
          )}
          <Text type="subhead" style={styles.words}>
            {outcome}
          </Text>
        </View>
      )}

      {isOpen && !place && (
        <Text type="footnote" color="ink3" style={styles.note}>
          You aren’t asked to vote on this one.
        </Text>
      )}
      {isOpen && place && !hasFailed && (
        <View pointerEvents={sent ? 'none' : 'auto'} style={styles.buttons}>
          {/* The first yes is filled until you have said one. Then there is only something else to change to. */}
          {yeses.map(({ answer, label }, index) => (
            <Button
              key={answer}
              label={mine === answer ? 'You said yes' : label}
              size="medium"
              kind={index === 0 && !isYes(mine) ? 'primary' : 'secondary'}
              disabled={mine === answer}
              onPress={() => onAnswer(answer)}
              style={styles.button}
            />
          ))}
          <Button
            label={mine === 'no' ? 'You said no' : 'No'}
            size="medium"
            kind="secondary"
            disabled={mine === 'no'}
            onPress={() => onAnswer('no')}
            style={[styles.button, yeses.length > 1 && styles.ownRow]}
          />
        </View>
      )}
    </View>
  );
}

function yesesFor(vote: Vote): { answer: Answer; label: string }[] {
  if (!hasThreeAnswers(vote)) return [{ answer: 'yes', label: yesLabel[vote.change.kind] }];
  const without = { answer: 'yes-without-me', label: 'Yes, go without me' } as const;
  return vote.place?.isNameOnly ? [without] : [{ answer: 'yes', label: 'Yes, I’m in' }, without];
}

const rank = { yes: 0, 'yes-without-me': 0, no: 1, none: 2 };

/** Fills from the left when an answer lands. */
function Bar({ answer }: { answer: Answer | null }) {
  const reducedMotion = useReducedMotion();
  const filled = useSharedValue(answer ? 1 : 0);

  useEffect(() => {
    const to = answer ? 1 : 0;
    filled.set(reducedMotion ? withTiming(to, { duration: timings.reducedMotionFade * 1000 }) : withSpring(to, springConfig(springs.lively)));
  }, [answer, filled, reducedMotion]);

  const style = useAnimatedStyle(() => ({ width: `${Math.min(1, Math.max(0, filled.get())) * 100}%` }));
  return (
    <View style={styles.bar}>
      <Animated.View style={[styles.fill, { backgroundColor: answer === 'no' ? colors.ink3 : colors.ink }, style]} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginVertical: space.s8,
    marginHorizontal: navMargin,
    padding: card.padding,
    borderRadius: radius.card,
    backgroundColor: colors.s1,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s12,
  },
  words: {
    flex: 1,
  },
  bars: {
    flexDirection: 'row',
    gap: bar.gap,
    marginTop: space.s12,
    marginBottom: space.s8,
  },
  bar: {
    flex: 1,
    height: bar.height,
    overflow: 'hidden',
    borderRadius: bar.radius,
    backgroundColor: colors.glassEdge,
  },
  fill: {
    height: '100%',
    borderRadius: bar.radius,
  },
  counts: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: space.s12,
  },
  count: {
    flexShrink: 1,
  },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s8,
    marginTop: space.s8,
  },
  note: {
    marginTop: space.s8,
  },
  buttons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.s8,
    marginTop: space.s12,
  },
  button: {
    flexGrow: 1,
    flexBasis: '40%',
    // So that "Yes, go without me" fits on one line in half a card.
    paddingHorizontal: space.s8,
  },
  ownRow: {
    flexBasis: '100%',
  },
});
