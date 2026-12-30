import { useIsFocused } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { Globe, type GlobeHandle, type GlobeProps } from '@/components/globe';
import { colors } from '@/constants/colors';

import { useGlobePlace, useStageCamera } from './globe-stage';
import type { globeAt } from './sizes';

export type GlobePlaceProps = Pick<
  GlobeProps,
  'homes' | 'pastHomes' | 'nameHome' | 'newest' | 'names' | 'plane' | 'spin' | 'interactive' | 'move' | 'onTurned'
> & {
  at: keyof typeof globeAt;
  data?: GlobeProps['data'];
  /** The globe turns to this place, and again whenever it changes */
  facing?: { latitude: number; longitude: number } | null;
};

/** Longer than one screen takes to fade into the next. */
const leaveAfterMs = 700;

/** Onboarding's globe, behind everything else on a step. Nothing on the screen depends on it. */
export function GlobePlace({ at, data = null, facing = null, plane = false, spin = 0, interactive = false, ...rest }: GlobePlaceProps) {
  const { width, height } = useWindowDimensions();
  const { radius, middle } = useGlobePlace(at);
  const camera = useStageCamera();
  const isFocused = useIsFocused();
  const globe = useRef<GlobeHandle>(null);
  const [isGone, setIsGone] = useState(false);

  // Steps already passed stay mounted for Back, and a full-screen picture each would add up.
  useEffect(() => {
    if (isFocused) return;
    const timer = setTimeout(() => setIsGone(true), leaveAfterMs);
    return () => {
      clearTimeout(timer);
      setIsGone(false);
    };
  }, [isFocused]);

  const [latitude, longitude] = [facing?.latitude, facing?.longitude];
  useEffect(() => {
    if (!isFocused || latitude === undefined || longitude === undefined) return;
    globe.current?.turnTo({ latitude, longitude });
  }, [isFocused, latitude, longitude]);

  return (
    <View pointerEvents={interactive ? 'box-none' : 'none'} style={styles.place}>
      {!isGone && (
        <Globe
          ref={globe}
          data={data}
          camera={camera}
          width={width}
          height={height}
          radius={radius}
          middle={middle}
          spin={spin}
          plane={plane}
          active={isFocused}
          interactive={interactive}
          {...rest}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  place: {
    ...StyleSheet.absoluteFill,
    overflow: 'hidden',
    backgroundColor: colors.bg2,
  },
});
