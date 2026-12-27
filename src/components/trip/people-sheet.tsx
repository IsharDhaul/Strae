// Who is going and how much each has put in (4.9).

import { Plus } from 'phosphor-react-native/src/icons/Plus';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Avatar } from '@/components/clip/avatar';
import type { TripSource } from '@/components/trip/trip-source';
import { likesLine } from '@/components/trip/words';
import { PressScale } from '@/components/ui/press-scale';
import { Row, RowList } from '@/components/ui/row';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { radius, sheet, size, space } from '@/constants/layout';
import type { Trip } from '@/lib/shapes';

type PeopleSheetProps = {
  visible: boolean;
  /** From the address, which is what finds a sample trip */
  tripId: string;
  trip: Trip;
  myId: string | null;
  source: TripSource;
  onClose: () => void;
  onClosed: () => void;
  onInvite: () => void;
};

export function PeopleSheet({ visible, tripId, trip, myId, source, onClose, onClosed, onInvite }: PeopleSheetProps) {
  const { height } = useWindowDimensions();
  const { members, ownerId, destination } = trip;
  const [likes, setLikes] = useState<Record<string, number> | null>(null);

  useEffect(() => {
    let isCurrent = true;
    source.getLikes(tripId).then(
      (found) => {
        if (isCurrent) setLikes(Object.fromEntries(found.members.map(({ person, likedClips }) => [person.id, likedClips])));
      },
      // The names are still true without the counts.
      (error: unknown) => console.error(error),
    );
    return () => {
      isCurrent = false;
    };
  }, [tripId, source]);

  const lineFor = (personId: string) => {
    // Someone the trip was handed to didn't start it.
    if (personId === ownerId && personId === members[0].id) return 'Started the trip';
    return likes ? likesLine(likes[personId] ?? 0, destination.name) : ' ';
  };
  const going = `${members.length} going`;

  return (
    <Sheet
      visible={visible}
      title={going}
      onClose={onClose}
      onClosed={onClosed}
      header={
        <View style={styles.header}>
          <Text type="title2" accessibilityRole="header" style={styles.title}>
            {going}
          </Text>
          <PressScale
            accessibilityLabel="Invite"
            hitSlop={(size.touch - size.button.small) / 2}
            onPress={onInvite}
            style={styles.invite}>
            <Plus size={13} color={colors.ink} weight="bold" />
            <Text type="footnoteStrong">Invite</Text>
          </PressScale>
        </View>
      }>
      <ScrollView alwaysBounceVertical={false} style={{ maxHeight: height * 0.6 }}>
        <RowList style={styles.list}>
          {members.map((person) => (
            <Row
              key={person.id}
              leading={<Avatar person={person} size={size.avatar} type="footnoteStrong" />}
              title={person.id === myId ? 'You' : person.name}
              subtitle={lineFor(person.id)}
              trailing={
                person.id === ownerId ? (
                  <Text type="footnote" color="ink3">
                    Organiser
                  </Text>
                ) : undefined
              }
            />
          ))}
        </RowList>
        <Text type="footnote" color="ink3" style={styles.note}>
          Up to 12 people. Everyone can add places and everyone votes. The invite link lasts seven days.
        </Text>
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: sheet.close,
    marginBottom: space.s4,
    paddingHorizontal: sheet.titleInset,
  },
  title: {
    flex: 1,
  },
  invite: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: size.button.small,
    paddingHorizontal: size.buttonPadding.small,
    borderRadius: radius.capsule,
    backgroundColor: colors.s2,
  },
  list: {
    paddingHorizontal: sheet.titleInset,
  },
  note: {
    paddingTop: space.s12,
    paddingHorizontal: sheet.titleInset,
  },
});
