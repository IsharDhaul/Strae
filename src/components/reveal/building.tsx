// Building the trip (4.16): the globe turns from home to where the trip starts, and the wait says
// what is being worked on in real counts.

import { useEffect, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { Globe, type GlobeHandle } from '@/components/globe';
import { counted, joined } from '@/components/trips/words';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { radius, screenMargin, space } from '@/constants/layout';
import { getHome } from '@/lib/home';
import type { City, PlanCounts } from '@/lib/shapes';

/** The shortest this screen shows, long enough to read it and watch the globe turn. */
export const BUILDING_MS = 2000;
/** A backdrop VoiceOver skips, so its counts are never read. */
const noCounts = { cities: 0, countries: 0, daysAway: null, miles: 0 };
/** The globe is up before it starts to turn. */
const TURN_AFTER_MS = 300;

type BuildingProps = {
  destination: City;
  /** Where the trip starts, or null when it starts from home */
  from: City | null;
  myId: string | null;
  /** Null until they have been counted */
  counts: PlanCounts | null;
};

export function Building({ destination, from, myId, counts }: BuildingProps) {
  const { width, height } = useWindowDimensions();
  const start = from ?? destination;
  const globe = useRef<GlobeHandle>(null);
  const [home, setHome] = useState<{ latitude: number; longitude: number } | null>(null);
  const done = useSharedValue(0);

  useEffect(() => {
    let isCurrent = true;
    // Read from this iPhone only, to know which way the globe faces first. It is never drawn or sent.
    const away = { latitude: start.latitude, longitude: start.longitude - 60 };
    (myId ? getHome(myId) : Promise.resolve(null)).then(
      (city) => {
        if (isCurrent) setHome(city ?? away);
      },
      () => {
        if (isCurrent) setHome(away);
      },
    );
    return () => {
      isCurrent = false;
    };
    // Read once: the globe only takes its first facing when it appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myId]);

  useEffect(() => {
    if (!home) return;
    const timer = setTimeout(() => globe.current?.turnTo(start), TURN_AFTER_MS);
    return () => clearTimeout(timer);
  }, [home, start]);

  useEffect(() => {
    // Stops short of the end: only the reveal starting says the plan is ready.
    done.set(withTiming(0.9, { duration: BUILDING_MS, easing: Easing.out(Easing.quad) }));
  }, [done]);

  const bar = useAnimatedStyle(() => ({ width: `${done.get() * 100}%` }));
  const cities = start.id === destination.id ? [destination] : [start, destination];

  return (
    <View style={styles.screen}>
      {home && (
        <Globe
          ref={globe}
          data={{ counts: noCounts, lights: cities.map((city) => ({ city, pastTripIds: [] })), rings: [], routes: [] }}
          width={width}
          height={height}
          radius={width * 0.64}
          middle={height * 0.45}
          start={home}
          spin={0}
          names={2}
          plane={false}
          interactive={false}
        />
      )}
      <View style={styles.words}>
        <Text type="title1" accessibilityRole="header" style={styles.centred}>
          {`Putting ${destination.name} in order`}
        </Text>
        <Text type="subhead" color="ink2" style={styles.centred}>
          {counts
            ? joined(
                counted(counts.likedClips, 'liked clip'),
                counted(counts.places, 'place'),
                counts.days > 0 ? counted(counts.days, 'day') : null,
              )
            : ' '}
        </Text>
        <View style={styles.track}>
          <Animated.View style={[styles.done, bar]} />
        </View>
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
    top: '74%',
    alignItems: 'center',
    gap: space.s12,
  },
  centred: {
    textAlign: 'center',
  },
  track: {
    width: 152,
    height: 3,
    overflow: 'hidden',
    borderRadius: radius.capsule,
    backgroundColor: colors.line,
  },
  done: {
    height: '100%',
    backgroundColor: colors.ink,
  },
});
