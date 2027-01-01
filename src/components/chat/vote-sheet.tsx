// Who has voted, and the three rules (4.11).

import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Avatar } from '@/components/clip/avatar';
import { bubble, ruleLabel } from '@/components/chat/sizes';
import { passesLine, startedLine } from '@/components/chat/words';
import { PlaceName } from '@/components/trip/age-label';
import { firstName, spokenName } from '@/components/trip/words';
import { Row, RowGroup, RowList } from '@/components/ui/row';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { sheet, space } from '@/constants/layout';
import { VOTE_HOURS, type Vote } from '@/lib/shapes';

type VoteSheetProps = { visible: boolean; vote: Vote; myId: string | null; now: number; onClose: () => void; onClosed: () => void };

// Which kind of yes it was isn't drawn on 4.11, so it isn't shown.
const words = { yes: 'Yes', 'yes-without-me': 'Yes', no: 'No' } as const;

export function VoteSheet({ visible, vote, myId, now, onClose, onClosed }: VoteSheetProps) {
  const { height } = useWindowDimensions();
  const { place, ballots, result } = vote;
  if (!place) return null;
  // Who has answered comes first, and you come last among the rest.
  const orderOf = (ballot: Vote['ballots'][number]) => (ballot.answer ? 0 : ballot.person.id === myId ? 2 : 1);
  const inOrder = [...ballots].sort((a, b) => orderOf(a) - orderOf(b));

  return (
    <Sheet
      visible={visible}
      title={spokenName(place)}
      onClose={onClose}
      onClosed={onClosed}
      header={
        <View style={styles.header}>
          <PlaceName place={place} type="title2" accessibilityRole="header" />
          <Text type="subhead" color="ink2">
            {startedLine(vote, myId, now)}
          </Text>
        </View>
      }>
      <ScrollView alwaysBounceVertical={false} style={{ maxHeight: height * 0.65 }}>
        <RowGroup style={styles.people}>
          {inOrder.map(({ person, answer }) => (
            <Row
              key={person.id}
              leading={<Avatar person={person} size={bubble.avatar} />}
              title={person.id === myId ? 'You' : firstName(person)}
              trailing={
                answer ? <Text type="headline">{words[answer]}</Text> : <Text color="ink3">{result ? 'Didn’t vote' : 'Not yet'}</Text>
              }
            />
          ))}
        </RowGroup>
        <RowList style={styles.rules}>
          <Rule label="Passes" text={passesLine(ballots.length)} />
          <Rule label={`After ${VOTE_HOURS} h`} text="The majority of votes cast decides" />
          <Rule label="A tie" text="Leaves it out" />
        </RowList>
      </ScrollView>
    </Sheet>
  );
}

function Rule({ label, text }: { label: string; text: string }) {
  return (
    <View accessible style={styles.rule}>
      <Text type="subhead" color="ink3" style={styles.label}>
        {label}
      </Text>
      <Text type="subhead" style={styles.text}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: sheet.titleInset,
    paddingBottom: space.s4,
  },
  // Rows of a group, but straight on the sheet.
  people: {
    paddingHorizontal: sheet.titleInset,
    backgroundColor: 'transparent',
  },
  rules: {
    marginTop: space.s8,
    paddingHorizontal: sheet.titleInset,
  },
  rule: {
    flexDirection: 'row',
    paddingVertical: 9,
  },
  label: {
    width: ruleLabel,
  },
  text: {
    flex: 1,
  },
});
