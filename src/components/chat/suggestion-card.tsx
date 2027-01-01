// Strae's own card, for a day with free time (4.10). It goes through the same vote as anyone's.

import { Check } from 'phosphor-react-native/src/icons/Check';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { lightTap } from '@/components/clip/haptics';
import { card, suggestion } from '@/components/chat/sizes';
import { hiddenPlace, priceText } from '@/components/chat/words';
import { PlaceName } from '@/components/trip/age-label';
import { shortDay, spokenName, weekdayName } from '@/components/trip/words';
import { joined } from '@/components/trips/words';
import { Button } from '@/components/ui/button';
import { PressScale } from '@/components/ui/press-scale';
import { RowList } from '@/components/ui/row';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { brandTextStyle } from '@/constants/fonts';
import { navMargin, radius, space } from '@/constants/layout';
import type { ChatItem, SuggestedPlace } from '@/lib/shapes';

type SuggestionCardProps = {
  item: Extract<ChatItem, { kind: 'suggestion' }>;
  /** Where a place already is on this trip */
  whereItIs: (placeId: string) => string | null;
  /** Resolves once the votes are open, or once it is known that they aren't */
  onVote: (placeIds: string[]) => Promise<void>;
};

export function SuggestionCard({ item, whereItIs, onVote }: SuggestionCardProps) {
  // A bar or club is never suggested to someone under 18 (PRD section 6.3).
  const places = item.places.filter(({ place }) => !place?.isNameOnly);
  // It may also have got there without this card, from Add a place.
  const alreadyIs = ({ place, voteId }: SuggestedPlace) => (place && whereItIs(place.id)) ?? (voteId === null ? null : 'Put to a vote');
  const free = places.flatMap((suggested) => (suggested.place && alreadyIs(suggested) === null ? [suggested.place.id] : []));
  const [ticked, setTicked] = useState<string[]>(free.slice(0, 1));
  const [isWorking, setIsWorking] = useState(false);
  const chosen = ticked.filter((id) => free.includes(id));
  const checkedOn = places.flatMap(({ price }) => price?.checkedOn ?? []).sort()[0];

  const toggle = (id: string) => {
    lightTap();
    setTicked(ticked.includes(id) ? ticked.filter((other) => other !== id) : [...ticked, id]);
  };
  const vote = async () => {
    setIsWorking(true);
    await onVote(chosen);
    setIsWorking(false);
  };

  return (
    <View style={styles.card}>
      <View style={styles.from}>
        <View style={styles.mark}>
          <Text allowFontScaling={false} accessible={false} style={[brandTextStyle(suggestion.letter), styles.letter]}>
            æ
          </Text>
        </View>
        <Text type="footnote" color="ink2">
          Strae · a suggestion
        </Text>
      </View>
      <Text type="callout" style={styles.text}>
        {/* The server sends no words when they could name a place this person may not see. */}
        {item.text || `${weekdayName(item.day)} has free time.`}
      </Text>
      <RowList style={styles.places}>
        {places.map((suggested, index) => (
          <PlaceRow
            key={suggested.place?.id ?? index}
            suggested={suggested}
            already={alreadyIs(suggested)}
            isTicked={chosen.includes(suggested.place?.id ?? '')}
            onToggle={toggle}
          />
        ))}
      </RowList>
      {free.length > 0 && (
        <Button
          label="Put it to a vote"
          kind="secondary"
          size="medium"
          disabled={chosen.length === 0}
          working={isWorking}
          onPress={() => void vote()}
          style={styles.button}
        />
      )}
      <Text type="footnote" color="ink3" style={styles.note}>
        Strae’s suggestions pass the same vote as anyone’s.{checkedOn ? ` Prices checked ${shortDay(checkedOn)}.` : ''}
      </Text>
    </View>
  );
}

type PlaceRowProps = { suggested: SuggestedPlace; already: string | null; isTicked: boolean; onToggle: (placeId: string) => void };

function PlaceRow({ suggested: { place, price }, already, isTicked, onToggle }: PlaceRowProps) {
  const about = place && joined(place.description, priceText(price));
  const words = (
    <View style={styles.words}>
      {place ? <PlaceName place={place} /> : <Text color="ink2">{hiddenPlace}</Text>}
      {!!about && (
        <Text type="subhead" color="ink2">
          {about}
        </Text>
      )}
    </View>
  );
  if (!place || already !== null) {
    return (
      <View accessible style={styles.row}>
        {words}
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
      accessibilityRole="checkbox"
      aria-checked={isTicked}
      accessibilityLabel={`${spokenName(place)}, ${about}`}
      onPress={() => onToggle(place.id)}
      style={styles.row}>
      {words}
      <View style={[styles.tick, isTicked && styles.ticked]}>
        {isTicked && <Check size={suggestion.letter} color={colors.bg} weight="bold" />}
      </View>
    </PressScale>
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
  from: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s8,
  },
  mark: {
    width: suggestion.mark,
    height: suggestion.mark,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.capsule,
    backgroundColor: colors.ink,
  },
  letter: {
    color: colors.bg,
    lineHeight: suggestion.mark - space.s4,
  },
  text: {
    marginTop: space.s8,
  },
  places: {
    marginTop: space.s4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s12,
    minHeight: suggestion.row,
    paddingVertical: space.s8,
  },
  words: {
    flex: 1,
  },
  tick: {
    width: suggestion.tick,
    height: suggestion.tick,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.capsule,
    borderWidth: suggestion.tickBorder,
    borderColor: colors.grabber,
  },
  ticked: {
    borderColor: colors.ink,
    backgroundColor: colors.ink,
  },
  button: {
    marginTop: space.s8,
  },
  note: {
    marginTop: space.s8,
    textAlign: 'center',
  },
});
