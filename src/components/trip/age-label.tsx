// A bar's or club's name with its age label: a small tag such as 18+ or 21+ (11.10 to 11.13).

import { StyleSheet, View } from 'react-native';

import { ageLabel } from '@/components/trip/sizes';
import { ageText } from '@/components/trip/words';
import { Text, type TextProps } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { space } from '@/constants/layout';
import type { Place } from '@/lib/shapes';

type PlaceNameProps = Pick<TextProps, 'type' | 'accessibilityRole'> & { place: Place };

export function PlaceName({ place, ...rest }: PlaceNameProps) {
  const age = ageText(place);
  const name = <Text {...rest}>{place.name}</Text>;
  if (age === null) return name;
  return (
    <View style={styles.row}>
      {name}
      <View style={styles.label}>
        <Text type="caption2" color="ink2">
          {age}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    // A name that fills the line puts the label under it.
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: space.s8,
  },
  label: {
    justifyContent: 'center',
    minHeight: ageLabel.height,
    paddingHorizontal: ageLabel.paddingX,
    borderRadius: ageLabel.radius,
    backgroundColor: colors.s3,
  },
});
