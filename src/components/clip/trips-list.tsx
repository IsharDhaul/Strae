import { Plus } from 'phosphor-react-native/src/icons/Plus';
import { StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/clip/avatar';
import { clipSheet } from '@/components/clip/clip-layout';
import { SheetNote, SheetRow, SheetRows } from '@/components/clip/clip-sheet';
import { Thumbnail } from '@/components/clip/thumbnail';
import { useLoaded } from '@/components/clip/use-loaded';
import { failureWords } from '@/components/clip/words';
import { FailedState, LoadingShape, LoadingState } from '@/components/ui/states';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { radius, size, space } from '@/constants/layout';
import { getTrips } from '@/lib/data/trips';
import type { Clip, TripSummary } from '@/lib/shapes';

type TripsListProps = {
  clip: Clip;
  onPick: (trip: TripSummary) => void;
  onNewTrip: () => void;
};

/** Add to a trip: the user's trips, nearest first. */
export function TripsList({ clip, onPick, onNewTrip }: TripsListProps) {
  const { data: trips, error, retry } = useLoaded(getTrips);

  if (error) {
    return (
      <FailedState
        title="Your trips didn’t load"
        message={failureWords(error, 'see your trips.', 'Nothing was added.')}
        onRetry={retry}
      />
    );
  }
  if (!trips) {
    return (
      <LoadingState>
        <View style={styles.loading}>
          {[0, 1, 2].map((row) => (
            <LoadingShape key={row} width="100%" height={size.thumbnail} />
          ))}
        </View>
      </LoadingState>
    );
  }

  const hasPlaces = clip.places.length > 0;
  return (
    <View>
      <SheetRows>
        {(hasPlaces ? trips : []).map((trip) => (
          <SheetRow
            key={trip.id}
            title={trip.name}
            subtitle={
              trip.members.length > 1 ? `${trip.members.length} going · starts a vote` : 'Just you · adds it straight away'
            }
            leading={<Thumbnail photo={trip.destination.photo} />}
            trailing={<Members trip={trip} />}
            onPress={() => onPick(trip)}
          />
        ))}
        <SheetRow
          title="New trip from this clip"
          leading={
            <Thumbnail>
              <Plus size={size.iconSmall} color={colors.ink} weight="bold" />
            </Thumbnail>
          }
          onPress={onNewTrip}
        />
      </SheetRows>
      <SheetNote>{noteFor(clip.places.length, trips.some((trip) => trip.members.length > 1))}</SheetNote>
    </View>
  );
}

const numberWords = ['', 'It', 'Both', 'All three', 'All four', 'All five', 'All six', 'All seven', 'All eight', 'All nine'];

function noteFor(count: number, hasGroup: boolean): string {
  if (count === 0) return 'This clip doesn’t name a place yet, so there is nothing to add to a trip.';
  const clipHas = `This clip has ${count} ${count === 1 ? 'place' : 'places'}.`;
  if (!hasGroup) return clipHas;
  if (count === 1) return `${clipHas} In a group trip it goes to the vote.`;
  return `${clipHas} ${numberWords[count] ?? `All ${count}`} go to the vote, and the group can take any of them.`;
}

/** Drawn for up to four people. A bigger group is only counted, so a long trip name has room. */
function Members({ trip: { members } }: { trip: TripSummary }) {
  if (members.length < 2 || members.length > 4) return null;
  const faces = members.slice(0, 3);
  const more = members.length - faces.length;
  return (
    <View style={styles.members}>
      {faces.map((person, index) => (
        <Avatar key={person.id} person={person} size={clipSheet.avatar} style={index > 0 && styles.overlap} />
      ))}
      {more > 0 && (
        <View style={[styles.more, styles.overlap]}>
          <Text type="caption2" allowFontScaling={false}>
            +{more}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  loading: {
    gap: clipSheet.rowPadding * 2,
    paddingVertical: clipSheet.rowPadding,
  },
  members: {
    flexDirection: 'row',
    marginRight: -space.s4,
  },
  overlap: {
    marginLeft: -clipSheet.avatarOverlap,
  },
  more: {
    width: clipSheet.avatar,
    height: clipSheet.avatar,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.capsule,
    borderWidth: size.hairline,
    borderColor: colors.glassEdge,
    backgroundColor: colors.s3,
  },
});
