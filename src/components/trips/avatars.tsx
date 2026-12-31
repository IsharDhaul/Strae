import { StyleSheet, View } from 'react-native';

import { PhotoFill } from '@/components/trips/photo';
import { avatars } from '@/components/trips/sizes';
import { initials } from '@/components/trips/words';
import { Text } from '@/components/ui/text';
import { colors, type ColorName } from '@/constants/colors';
import { radius } from '@/constants/layout';
import type { Person } from '@/lib/shapes';

type AvatarsProps = {
  people: Person[];
  size: 'large' | 'small';
  /** What they sit on, which the ring around each one matches */
  on?: ColorName;
};

/** Who is going, overlapping, with the rest as a number. The line beside it says the same in words. */
export function Avatars({ people, size, on = 'bg' }: AvatarsProps) {
  const { size: diameter, step } = avatars[size];
  // The ring is drawn outside the circle, so the first one still lines up with the words.
  const outer = diameter + avatars.ring * 2;
  const shown = people.slice(0, avatars.shown);
  const rest = people.length - shown.length;
  const labels = [
    ...shown.map((person) => ({ key: person.id, text: initials(person), photo: person.photo })),
    ...(rest > 0 ? [{ key: 'rest', text: `+${rest}`, photo: null }] : []),
  ];

  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.row}>
      {labels.map(({ key, text, photo }, index) => (
        <View
          key={key}
          style={[
            styles.avatar,
            { width: outer, height: outer, marginLeft: index === 0 ? -avatars.ring : step - outer, borderColor: colors[on] },
          ]}>
          {photo ? (
            <PhotoFill photo={photo} />
          ) : (
            <Text type="dockLabel" allowFontScaling={false}>
              {text}
            </Text>
          )}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    marginVertical: -avatars.ring,
  },
  avatar: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderRadius: radius.capsule,
    borderWidth: avatars.ring,
    backgroundColor: colors.s3,
  },
});
