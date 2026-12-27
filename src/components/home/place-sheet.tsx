// The small sheet a tap on a light raises (mock 2.4): what you did there and what you scored it.

import { StyleSheet, View } from 'react-native';

import { PhotoStrip } from '@/components/home/photo-strip';
import { useTripPhotos } from '@/components/home/trip-photos';
import { stayLine } from '@/components/home/words';
import { joined } from '@/components/trips/words';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { space } from '@/constants/layout';
import type { City, PastTrip } from '@/lib/shapes';

type PlaceSheetProps = {
  visible: boolean;
  /** Kept while the sheet slides away */
  city: City | null;
  /** The newest trip there. Null for somewhere wanted, or only passed through */
  trip: PastTrip | null;
  isWanted: boolean;
  /** Whose photos to look for. Null in a sample */
  accountId: string | null;
  onClose: () => void;
  onClosed: () => void;
  onOpenTrip: (pastTripId: string) => void;
  onAbout: (city: City) => void;
};

export function PlaceSheet({ city, trip, isWanted, accountId, onOpenTrip, onAbout, ...sheet }: PlaceSheetProps) {
  const stop = trip?.stops.find((each) => each.city.id === city?.id);
  const line = city && joined(city.country, stayLine(stop?.days ?? null, trip?.month ?? null), isWanted ? 'On your Want to go' : null);
  const score = stop?.score ?? null;
  // Only shown if photos are already allowed: a tap on a light asks for nothing.
  const { byCity } = useTripPhotos(sheet.visible ? trip : null, accountId);
  return (
    <Sheet
      {...sheet}
      clear
      title={city?.name ?? ''}
      header={
        <View accessible style={styles.header}>
          <View style={styles.names}>
            <Text type="title2" accessibilityRole="header">
              {city?.name}
            </Text>
            <Text type="subhead" color="ink2">
              {line}
            </Text>
          </View>
          {score !== null && (
            <Text type="title1" accessibilityLabel={`You scored it ${score.toFixed(1)}`}>
              {score.toFixed(1)}
            </Text>
          )}
        </View>
      }>
      {city && <PhotoStrip uris={byCity.get(city.id)?.uris ?? []} place={city.name} />}
      <View style={styles.buttons}>
        {trip && <Button label="Open the trip" size="medium" onPress={() => onOpenTrip(trip.id)} style={styles.open} />}
        {city && (
          <Button
            label={`About ${city.name}`}
            kind="secondary"
            size="medium"
            onPress={() => onAbout(city)}
            style={!trip && styles.open}
          />
        )}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.s12, paddingHorizontal: space.s4 },
  names: { flex: 1 },
  buttons: { flexDirection: 'row', gap: space.s8, marginTop: space.s16 },
  open: { flex: 1 },
});
