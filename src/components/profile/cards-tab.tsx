// The Cards tab on Profile: the story cards already made. Making one, and the cards themselves, are
// Story cards (S12), which this only opens.

import { router } from 'expo-router';
import { Ticket } from 'phosphor-react-native/src/icons/Ticket';
import { StyleSheet, View } from 'react-native';

import type { ProfileSource } from '@/components/profile/data';
import { TabMessage } from '@/components/profile/tab-message';
import { cardStyleWords, shortDay } from '@/components/profile/words';
import { useLoad, whatHappened } from '@/components/trips/use-load';
import { joined } from '@/components/trips/words';
import { Row, RowList } from '@/components/ui/row';
import { FailedState, LoadingShape, LoadingState } from '@/components/ui/states';
import { colors } from '@/constants/colors';
import { radius, size, space } from '@/constants/layout';

const openCards = () => router.push('/cards');

export function CardsTab({ source }: { source: ProfileSource }) {
  const { data: cards, error, reload } = useLoad(source.getCards);

  if (cards === null) {
    return error ? (
      <View style={styles.message}>
        <FailedState
          title="Your story cards didn’t load"
          message={whatHappened(error, 'The cards you saved are still in your photos.')}
          onRetry={() => void reload()}
        />
      </View>
    ) : (
      <LoadingState>
        {[0, 1].map((row) => (
          <View key={row} style={styles.loadingRow}>
            <LoadingShape width={size.touch} height={size.touch} />
            <LoadingShape width="60%" height={space.s16} />
          </View>
        ))}
      </LoadingState>
    );
  }

  if (cards.length === 0) {
    return (
      <TabMessage
        title="No story cards yet"
        message="Make one from a trip you’ve finished, such as a boarding pass or a receipt, or from your globe."
        action={{ label: 'Make a story card', onPress: openCards }}
      />
    );
  }

  return (
    <RowList>
      {cards.map((card) => (
        <Row
          key={card.id}
          // A card that is about no finished trip, such as your globe, goes by its style.
          title={card.tripName ?? cardStyleWords[card.style]}
          subtitle={joined(card.tripName === null ? null : cardStyleWords[card.style], shortDay(card.madeAt))}
          leading={
            <View style={styles.tile}>
              <Ticket size={size.icon} color={colors.ink2} />
            </View>
          }
          onPress={openCards}
        />
      ))}
    </RowList>
  );
}

const styles = StyleSheet.create({
  message: {
    paddingTop: space.s24,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s12,
    minHeight: size.row,
  },
  tile: {
    width: size.touch,
    height: size.touch,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.thumbnail,
    backgroundColor: colors.s2,
  },
});
