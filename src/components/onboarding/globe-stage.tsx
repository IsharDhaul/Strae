// One globe for the whole of onboarding. Every step draws it from the same camera, so while one
// screen fades into the next the globe is the same object, moving to its new place.

import { createContext, use, useMemo, type ReactNode } from 'react';
import { useWindowDimensions } from 'react-native';

import { useGlobeCamera, type GlobeCamera } from '@/components/globe';

import { drawnOn, globeAt, horizon } from './sizes';

/** From the mock's Welcome screen. */
const start = { latitude: 30, longitude: -52 };

const StageContext = createContext<GlobeCamera | null>(null);

export function GlobeStage({ children }: { children: ReactNode }) {
  const place = useGlobePlace('full');
  const { height } = useWindowDimensions();
  // It starts below the screen and rises, once.
  const { latitude, longitude, zoom, radius, middle } = useGlobeCamera({
    start,
    radius: place.radius,
    middle: height + place.radius,
  });
  const camera = useMemo(
    () => ({ latitude, longitude, zoom, radius, middle }),
    [latitude, longitude, middle, radius, zoom],
  );
  return <StageContext value={camera}>{children}</StageContext>;
}

export function useStageCamera(): GlobeCamera {
  const camera = use(StageContext);
  if (!camera) throw new Error('useStageCamera needs GlobeStage above it');
  return camera;
}

/** The mock's measurements, fitted to this phone. */
export function useGlobePlace(at: keyof typeof globeAt) {
  const { width, height } = useWindowDimensions();
  const down = height / drawnOn.height;
  const scale = Math.min(width / drawnOn.width, down);
  const { radius, middle, words } = globeAt[at];
  // The horizon is as wide as the screen whatever its height, so only its lower edge is placed.
  if (at === 'horizon') {
    const wide = (radius * width) / drawnOn.width;
    return { radius: wide, middle: (radius + middle) * down - wide, words: height * horizon.title };
  }
  return { radius: radius * scale, middle: middle * down, words: words * down };
}
