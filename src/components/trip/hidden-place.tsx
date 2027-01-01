import { Moon } from 'phosphor-react-native/src/icons/Moon';
import { StyleSheet, View } from 'react-native';

import { Thumbnail } from '@/components/trips/photo';
import { colors } from '@/constants/colors';
import { size as sizes } from '@/constants/layout';
import type { PlaceOr18Plus } from '@/lib/shapes';

type PlacePhotoProps = { place: PlaceOr18Plus; size: number; radius: number };

/** A place's photo, or a moon for someone under 18 when it is a bar, a club or 18+ (11.10 to 11.13). */
export function PlacePhoto({ place, ...shape }: PlacePhotoProps) {
  return place && !place.isNameOnly ? <Thumbnail photo={place.photo} {...shape} /> : <MoonTile {...shape} />;
}

function MoonTile({ size, radius }: { size: number; radius: number }) {
  return (
    <View style={[styles.tile, { width: size, height: size, borderRadius: radius }]}>
      <Moon size={sizes.iconSmall} color={colors.ink2} />
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.s3,
  },
});
