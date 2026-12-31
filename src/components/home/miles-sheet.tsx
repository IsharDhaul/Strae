// Miles, explained leg by leg, with the offer to count them automatically (mock 2.7 and 9.12).

import { Linking, StyleSheet, View } from 'react-native';

import type { HomeData } from '@/components/home/data';
import { legsShown } from '@/components/home/sizes';
import type { Counting } from '@/components/home/use-miles';
import { byMode, dayAndMonth } from '@/components/home/words';
import { counted } from '@/components/trips/words';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { size, space } from '@/constants/layout';

type MilesSheetProps = {
  visible: boolean;
  onClose: () => void;
  data: HomeData;
  counting: Counting;
  onCount: () => void;
};

const OLDER_TRIPS = 'Trips from before you joined are on your globe but are not counted in miles.';

export function MilesSheet({ visible, onClose, data, counting, onCount }: MilesSheetProps) {
  const { mileRows, miles, account } = data;
  const title = `${miles.toLocaleString('en-US')} ${miles === 1 ? 'mile' : 'miles'} since ${dayAndMonth(account.joinedOn)}`;
  const shown = mileRows.slice(0, legsShown);
  const older = mileRows.length - shown.length;
  // Under 18 there is no offer at all.
  const offer = account.isUnder18 ? null : counting;

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={title}
      header={
        <Text type="title1" accessibilityRole="header" style={styles.inset}>
          {title}
        </Text>
      }>
      <View style={styles.inset}>
        <Text color="ink2" style={styles.words}>
          {offer === 'off'
            ? 'Location is off for Strae, so miles come from trips you add. That works; it just means adding each one.'
            : `${latest(data)}${OLDER_TRIPS}`}
        </Text>

        {offer !== 'off' &&
          shown.map((leg, index) => (
            <View key={index} style={[styles.leg, index > 0 && styles.between]}>
              <Text type="subhead" style={styles.where}>
                {leg.from} to {leg.to}
              </Text>
              <Text type="subhead" color="ink2">
                {leg.miles.toLocaleString('en-US')} mi
              </Text>
            </View>
          ))}
        {offer !== 'off' && older > 0 && (
          <Text type="footnote" color="ink3">
            And {counted(older, 'earlier leg')}.
          </Text>
        )}

        {offer === 'ask' && (
          <>
            <Text type="footnote" color="ink3" style={styles.words}>
              Strae can count miles on its own while you travel. It never shows where you are, and stops near home.
            </Text>
            <Button label="Count miles automatically" onPress={onCount} style={styles.first} />
            <Button label="Keep adding trips myself" kind="text" onPress={onClose} />
          </>
        )}
        {offer === 'on' && (
          <Text type="footnote" color="ink3" style={styles.words}>
            Strae is counting miles while the app is open. It never shows where you are, and stops near home.
          </Text>
        )}
        {offer === 'off' && (
          <>
            <Button label="Open iPhone Settings" onPress={() => void Linking.openSettings()} style={styles.first} />
            <Button label="Keep adding trips myself" kind="text" onPress={onClose} />
          </>
        )}
      </View>
    </Sheet>
  );
}

/** "Boston to New York and back, by train, logged on 4 December. " Empty with no miles yet. */
function latest({ mileRows }: HomeData): string {
  if (mileRows.length === 0) return 'Miles start counting with your next trip. ';
  const day = mileRows.filter((row) => row.loggedOn === mileRows[0].loggedOn);
  const [first, last] = [day[0], day[day.length - 1]];
  const andBack = day.length > 1 && last.to === first.from;
  const to = andBack ? first.to : last.to;
  const how = byMode(first.mode);
  return `${first.from} to ${to}${andBack ? ' and back' : ''}${how ? `, ${how}` : ''}, logged on ${dayAndMonth(first.loggedOn)}. `;
}

const styles = StyleSheet.create({
  inset: { paddingHorizontal: space.s4 },
  words: { marginTop: space.s12 },
  leg: { flexDirection: 'row', gap: space.s12, paddingVertical: space.s12 },
  between: { borderTopWidth: size.hairline, borderTopColor: colors.line },
  where: { flex: 1 },
  first: { marginTop: space.s16 },
});
