// Building the trip (4.16): the globe turns to where the trip starts, and the wait says what is being
// worked on in real counts. The turning globe is the only sign of work: no bar, no spinner.

import { useEffect, useRef } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Globe, type GlobeHandle } from '@/components/globe';
import { counted, joined, shortDates } from '@/components/trips/words';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { screenMargin, space } from '@/constants/layout';
import type { City, Day, PlanCounts } from '@/lib/shapes';

/** The shortest this screen shows, long enough to read it and watch the globe turn. */
export const BUILDING_MS = 2800;
/** A backdrop VoiceOver skips, so its counts are never read. */
const noCounts = { cities: 0, countries: 0, daysAway: null, miles: 0 };
/** The globe is up and still before it starts to turn. */
const TURN_AFTER_MS = 700;
/** How far round the globe starts from where it is going, in degrees. Never from home (PRD rule 20). */
const TURN = 70;

type BuildingProps = {
  destination: City;
  /** Where the trip starts, or null when it starts from home */
  from: City | null;
  dates: { startsOn: Day; endsOn: Day } | null;
  /** Null until they have been counted */
  counts: PlanCounts | null;
};

export function Building({ destination, from, dates, counts }: BuildingProps) {
  const { width, height } = useWindowDimensions();
  const { bottom } = useSafeAreaInsets();
  const start = from ?? destination;
  const globe = useRef<GlobeHandle>(null);

  useEffect(() => {
    const timer = setTimeout(() => globe.current?.turnTo(start), TURN_AFTER_MS);
    return () => clearTimeout(timer);
  }, [start]);

  const cities = start.id === destination.id ? [destination] : [start, destination];

  return (
    <View style={styles.screen}>
      <Globe
        ref={globe}
        data={{ counts: noCounts, lights: cities.map((city) => ({ city, pastTripIds: [] })), rings: [], routes: [] }}
        width={width}
        height={height}
        radius={width * 0.7}
        middle={height * 0.4}
        start={{ latitude: start.latitude, longitude: start.longitude - TURN }}
        spin={0}
        names={2}
        plane={false}
        interactive={false}
      />
      <View style={[styles.words, { bottom: bottom + space.s56 }]}>
        {dates && (
          <Text type="data" color="ink2">
            {shortDates(dates.startsOn, dates.endsOn)}
          </Text>
        )}
        <Text type="largeTitle" accessibilityRole="header" accessibilityLabel={`Building the plan for ${destination.name}`}>
          {destination.name}
        </Text>
        <Text type="subhead" color="ink2">
          {counts
            ? joined(
                counted(counts.likedClips, 'liked clip'),
                counted(counts.places, 'place'),
                counts.days > 0 ? counted(counts.days, 'day') : null,
              )
            : ' '}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.bg,
  },
  words: {
    position: 'absolute',
    left: screenMargin,
    right: screenMargin,
    gap: space.s4,
  },
});
