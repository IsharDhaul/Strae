import { StyleSheet, View } from 'react-native';

import { avatars } from '@/components/trips/sizes';
import { initials } from '@/components/trips/words';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { radius } from '@/constants/layout';
import type { Person } from '@/lib/shapes';

/** Who is going, overlapping, with the rest as a number. The line beside it says the same in words. */
export function Avatars({ people, size }: { people: Person[]; size: 'large' | 'small' }) {
  const { size: diameter, step } = avatars[size];
  const shown = people.slice(0, avatars.shown);
  const rest = people.length - shown.length;
  const labels = [
    ...shown.map((person) => ({ key: person.id, text: initials(person) })),
    ...(rest > 0 ? [{ key: 'rest', text: `+${rest}` }] : []),
  ];

  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.row}>
      {labels.map(({ key, text }, index) => (
        <View
          key={key}
          style={[
            styles.avatar,
            { width: diameter, height: diameter, marginLeft: index === 0 ? 0 : step - diameter },
          ]}>
          <Text type="dockLabel" allowFontScaling={false}>
            {text}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
  },
  avatar: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.capsule,
    borderWidth: avatars.ring,
    borderColor: colors.bg,
    backgroundColor: colors.s3,
  },
});
