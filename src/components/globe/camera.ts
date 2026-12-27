// Where the globe is and which way it faces. Screens that follow one another, such as onboarding,
// share one of these, so the globe moves between them as a single object and never cuts.

import { useSharedValue, type SharedValue } from 'react-native-reanimated';

import { keepUpright, type Place } from './geometry';

export type GlobeCamera = {
  latitude: SharedValue<number>;
  longitude: SharedValue<number>;
  zoom: SharedValue<number>;
  /** Half the globe's width, before any pinch */
  radius: SharedValue<number>;
  /** How far down the middle of the globe is */
  middle: SharedValue<number>;
};

export function useGlobeCamera({ start, radius, middle }: { start: Place; radius: number; middle: number }): GlobeCamera {
  return {
    latitude: useSharedValue(keepUpright(start.latitude)),
    longitude: useSharedValue(start.longitude),
    zoom: useSharedValue(1),
    radius: useSharedValue(radius),
    middle: useSharedValue(middle),
  };
}
