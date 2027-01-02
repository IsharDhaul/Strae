// The place card: a wide picture for a message, 1200 by 630. The place's own photo, its name, its
// city and who wants to go. It is only ever the place's photo from our table, never a frame of a
// creator's clip. Not in the mock: built from its written description.

import { StyleSheet, View } from 'react-native';

import { Shade } from '@/components/trips/photo';
import { colors } from '@/constants/colors';
import type { CityOrPlace } from '@/lib/shapes';

import { Mark, Mono, Photo, Plain, Serif } from './parts';
import { link } from './sizes';
import { firstName } from './words';

export function PlaceCard({ what, name }: { what: CityOrPlace; name: string }) {
  const photo = what.kind === 'city' ? what.city.photo : what.place.photo;
  const title = what.kind === 'city' ? what.city.name : what.place.name;
  const where = what.kind === 'city' ? what.city.country : `${what.place.city.name}, ${what.place.city.country}`;
  return (
    <View style={styles.card}>
      <Photo picture={photo?.url ?? null} style={StyleSheet.absoluteFill} />
      {photo && <Shade from="top" color="bg3" opacity={0.55} />}
      {photo && <Shade from="bottom" color="bg3" opacity={0.9} />}
      <View style={styles.top}>
        <Mark size={17} />
      </View>
      <View style={styles.foot}>
        <Serif size={28}>{title}</Serif>
        <Plain size={12}>{where}</Plain>
        <Mono size={8} color={colors.ink} spaced={1.2} style={styles.wants}>
          {`${firstName(name).toUpperCase()} WANTS TO GO`}
        </Mono>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    ...link,
    backgroundColor: colors.s1,
    overflow: 'hidden',
  },
  top: {
    position: 'absolute',
    top: 14,
    left: 18,
  },
  foot: {
    position: 'absolute',
    left: 18,
    right: 18,
    bottom: 16,
    gap: 2,
  },
  wants: {
    marginTop: 8,
  },
});
