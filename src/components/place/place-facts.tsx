import { openBrowserAsync } from 'expo-web-browser';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/clip/avatar';
import { bestMonthsLine, distanceLine, onStraeLine, visitsLine } from '@/components/place/facts-words';
import { fact } from '@/components/search/sizes';
import { RowList } from '@/components/ui/row';
import { LoadingShape, LoadingState } from '@/components/ui/states';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { space } from '@/constants/layout';
import type { City, PlacePage } from '@/lib/shapes';

/** More friends than this become "and 4 more". */
const MOST_FRIENDS = 3;

/** What this place is to you. A fact nobody knows yet is left out, not shown empty. */
export function PlaceFacts({ page, from }: { page: PlacePage; from: City | null }) {
  const { what, bestMonths, myScore, myVisits, friends } = page;
  const distance = from && distanceLine(from, what);
  const visits = visitsLine(myVisits);
  const moreFriends = friends.length - MOST_FRIENDS;
  return (
    <RowList>
      {from && distance && (
        <Fact label={`From ${from.name}`}>
          <Text type="subhead">{distance}</Text>
        </Fact>
      )}
      {bestMonths && (
        <Fact label="Best months">
          <Text type="subhead">
            {bestMonthsLine(bestMonths)}{' '}
            <Text
              type="subhead"
              color="ink2"
              accessibilityRole="link"
              onPress={() => void openBrowserAsync(bestMonths.sourceUrl)}
              style={styles.source}>
              Source
            </Text>
          </Text>
        </Fact>
      )}
      {visits && (
        <Fact label="You’ve been">
          <Text type="subhead">{visits}</Text>
        </Fact>
      )}
      {myScore !== null && (
        <Fact label="You">
          <Text type="subhead">You scored it {myScore.toFixed(1)}</Text>
        </Fact>
      )}
      {friends.length > 0 && (
        <Fact label="Friends">
          {friends.slice(0, MOST_FRIENDS).map(({ person, score }) => (
            <View key={person.id} style={styles.friend}>
              <Avatar person={person} size={fact.avatar} />
              <Text type="subhead" style={styles.friendWords}>
                {/* Never the year: when a friend went is theirs (PRD rule 21). */}
                {person.name.split(' ')[0]} scored it {score.toFixed(1)}
              </Text>
            </View>
          ))}
          {moreFriends > 0 && (
            <Text type="subhead" color="ink2">
              and {moreFriends} more
            </Text>
          )}
        </Fact>
      )}
      <Fact label="On Strae">
        <Text type="subhead">{onStraeLine(page)}</Text>
      </Fact>
    </RowList>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.fact}>
      <Text type="subhead" color="ink3" style={styles.label}>
        {label}
      </Text>
      <View style={styles.value}>{children}</View>
    </View>
  );
}

export function LoadingFacts() {
  return (
    <LoadingState>
      {[0, 1, 2].map((row) => (
        <View key={row} style={styles.fact}>
          <LoadingShape width={space.s56 + space.s24} height={space.s20} />
          <View style={styles.value}>
            <LoadingShape width="80%" height={space.s20} />
          </View>
        </View>
      ))}
    </LoadingState>
  );
}

const styles = StyleSheet.create({
  fact: {
    flexDirection: 'row',
    gap: fact.gap,
    paddingVertical: fact.padding,
  },
  label: {
    width: fact.label,
  },
  value: {
    flex: 1,
    gap: space.s4,
  },
  friend: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s8,
  },
  friendWords: {
    flex: 1,
  },
  source: {
    textDecorationLine: 'underline',
    textDecorationColor: colors.ink3,
  },
});
