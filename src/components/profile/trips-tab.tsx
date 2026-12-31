// The Trips tab on Profile (7.1): every finished trip, the newest one large and the rest in pairs.

import { router } from 'expo-router';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { tripTile } from '@/components/profile/sizes';
import { TabMessage } from '@/components/profile/tab-message';
import { shortMonth } from '@/components/profile/words';
import { PhotoFill, Shade } from '@/components/trips/photo';
import { PressScale } from '@/components/ui/press-scale';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { radius, screenMargin } from '@/constants/layout';
import type { PastTrip } from '@/lib/shapes';

type TripsTabProps = {
  /** Newest first */
  trips: PastTrip[];
  /** Which of Home's made-up globes these came from, so a tap opens the same sample trip */
  homeSample: string | null;
};

export function TripsTab({ trips, homeSample }: TripsTabProps) {
  const { width } = useWindowDimensions();
  if (trips.length === 0) {
    return (
      <TabMessage
        title="No trips yet"
        message="A trip joins your globe when it ends. Ones found in your photos show up here too."
      />
    );
  }
  const [newest, ...rest] = trips;
  // Two across, with the same gap between them as under them.
  const half = (width - screenMargin * 2 - tripTile.gap) / 2;
  return (
    <View style={styles.tiles}>
      <TripTile trip={newest} homeSample={homeSample} />
      <View style={styles.pairs}>
        {rest.map((trip) => (
          <TripTile key={trip.id} trip={trip} width={half} homeSample={homeSample} />
        ))}
      </View>
    </View>
  );
}

/** Without a `width` it is the large one, as wide as the page. */
function TripTile({ trip, width, homeSample }: { trip: PastTrip; width?: number; homeSample: string | null }) {
  const isLarge = width === undefined;
  const when = trip.month === null ? null : shortMonth(trip.month);
  const photo = trip.stops.find((stop) => stop.city.photo !== null)?.city.photo ?? null;
  return (
    <PressScale
      accessibilityLabel={when ? `${trip.name}, ${when}` : trip.name}
      onPress={() =>
        router.push({
          pathname: '/home/[pastTrip]',
          params: homeSample ? { pastTrip: trip.id, sample: homeSample } : { pastTrip: trip.id },
        })
      }
      style={[styles.tile, isLarge ? styles.large : [styles.small, { width }]]}>
      <PhotoFill photo={photo} />
      {photo && <Shade from="bottom" color="bg3" />}
      <Text type={isLarge ? 'headline' : 'subheadStrong'} color={photo ? 'white' : 'ink'} numberOfLines={isLarge ? 1 : 2}>
        {trip.name}
      </Text>
      {when && (
        <Text type="footnote" color={photo ? 'white' : 'ink2'} numberOfLines={1}>
          {when}
        </Text>
      )}
    </PressScale>
  );
}

const styles = StyleSheet.create({
  tiles: {
    gap: tripTile.gap,
  },
  pairs: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: tripTile.gap,
  },
  tile: {
    justifyContent: 'flex-end',
    overflow: 'hidden',
    paddingHorizontal: tripTile.padding,
    paddingBottom: tripTile.paddingBottom,
    backgroundColor: colors.s1,
  },
  large: {
    height: tripTile.hero,
    borderRadius: radius.heroPhoto,
  },
  small: {
    height: tripTile.small,
    borderRadius: radius.card,
  },
});
