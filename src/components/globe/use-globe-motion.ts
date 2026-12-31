// How the globe turns: under a finger, coasting after it, to a place, and slowly by itself. Also
// the plane's clock. All of it runs on the UI thread, so it stays smooth while the app is busy.

import { useEffect } from 'react';
import { usePanGesture, usePinchGesture } from 'react-native-gesture-handler';
import {
  cancelAnimation,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { globeFriction, springConfig, springs, timings } from '@/constants/motion';

import type { GlobeCamera } from './camera';
import { degreesPerPoint, keepUpright, shortWay, type Place } from './geometry';

/** From the mock: a leg takes about four seconds, and the globe waits before it turns by itself. */
const legMs = 4200;
const restMs = 1400;
/** Degrees a second. Slower than this, a coasting globe has stopped. */
const stopped = 0.12;
const zoomRange = { min: 1, max: 3 };

type Options = {
  camera: GlobeCamera;
  radius: number;
  /** Degrees a second, when left alone */
  spin: number;
  legCount: number;
  /** False stops everything, for a globe nobody can see */
  active: boolean;
  onLeg: (index: number) => void;
  /** A finger has started turning it */
  onTurned?: () => void;
};

export function useGlobeMotion({ camera, radius, spin, legCount, active, onLeg, onTurned }: Options) {
  const reducedMotion = useReducedMotion();
  const { latitude, longitude, zoom } = camera;
  const speedX = useSharedValue(0);
  const speedY = useSharedValue(0);
  const isHeld = useSharedValue(false);
  const isTurning = useSharedValue(false);
  const restedMs = useSharedValue(restMs);
  const legIndex = useSharedValue(0);
  const legAge = useSharedValue(0);
  /** Turns with Reduce Motion fade out and in again */
  const opacity = useSharedValue(1);

  const frames = useFrameCallback(({ timeSincePreviousFrame }) => {
    'worklet';
    // After a pause the gap is long, and nothing should jump.
    const ms = Math.min(64, timeSincePreviousFrame ?? 0);

    if (legCount > 0) {
      const age = legAge.get() + ms;
      if (age < legMs) {
        legAge.set(age);
      } else {
        const next = (legIndex.get() + 1) % legCount;
        legAge.set(0);
        legIndex.set(next);
        scheduleOnRN(onLeg, next);
      }
    }

    if (isHeld.get() || isTurning.get()) return;
    if (Math.hypot(speedX.get(), speedY.get()) > stopped) {
      longitude.set(longitude.get() + (speedX.get() * ms) / 1000);
      latitude.set(keepUpright(latitude.get() + (speedY.get() * ms) / 1000));
      const slower = globeFriction ** ((ms * 60) / 1000);
      speedX.set(speedX.get() * slower);
      speedY.set(speedY.get() * slower);
      restedMs.set(0);
    } else if (restedMs.get() < restMs) {
      restedMs.set(restedMs.get() + ms);
    } else if (spin !== 0 && !reducedMotion) {
      longitude.set(longitude.get() + (spin * ms) / 1000);
    }
  }, false);

  useEffect(() => {
    frames.setActive(active);
    return () => frames.setActive(false);
  }, [active, frames]);

  // The list of legs can get shorter, such as when a trip is removed.
  useEffect(() => {
    legIndex.set(0);
    legAge.set(0);
  }, [legAge, legCount, legIndex]);

  const stop = () => {
    'worklet';
    cancelAnimation(longitude);
    cancelAnimation(latitude);
    cancelAnimation(opacity);
    opacity.set(1);
    isTurning.set(false);
    speedX.set(0);
    speedY.set(0);
    restedMs.set(0);
  };

  const pan = usePanGesture({
    minDistance: 2,
    maxPointers: 1,
    onBegin: () => {
      'worklet';
      stop();
      isHeld.set(true);
    },
    onActivate: () => {
      'worklet';
      if (onTurned) scheduleOnRN(onTurned);
    },
    onUpdate: (event) => {
      'worklet';
      const degrees = degreesPerPoint(radius * zoom.get());
      // Circles of latitude shrink towards the poles, so the same drag is more degrees there.
      const across = degrees / Math.cos((latitude.get() * Math.PI) / 180);
      longitude.set(longitude.get() - event.changeX * across);
      latitude.set(keepUpright(latitude.get() + event.changeY * degrees));
    },
    onDeactivate: (event) => {
      'worklet';
      const degrees = degreesPerPoint(radius * zoom.get());
      speedX.set((-event.velocityX * degrees) / Math.cos((latitude.get() * Math.PI) / 180));
      speedY.set(event.velocityY * degrees);
    },
    onFinalize: () => {
      'worklet';
      isHeld.set(false);
    },
  });

  const pinch = usePinchGesture({
    onUpdate: (event) => {
      'worklet';
      zoom.set(Math.min(zoomRange.max, Math.max(zoomRange.min, zoom.get() * event.scaleChange)));
      restedMs.set(0);
    },
  });

  /** Brings a place to the middle. */
  const turnToPlace = (place: Place) => {
    'worklet';
    stop();
    const toLatitude = keepUpright(place.latitude);
    const toLongitude = shortWay(longitude.get(), place.longitude);
    if (reducedMotion) {
      const half = { duration: (timings.reducedMotionFade * 1000) / 2 };
      opacity.set(
        withSequence(
          withTiming(0, half, (finished) => {
            if (!finished) return;
            latitude.set(toLatitude);
            longitude.set(toLongitude);
          }),
          withTiming(1, half),
        ),
      );
      return;
    }
    isTurning.set(true);
    latitude.set(withSpring(toLatitude, springConfig(springs.globe)));
    longitude.set(
      withSpring(toLongitude, springConfig(springs.globe), (finished) => {
        if (finished) isTurning.set(false);
      }),
    );
  };

  return { legIndex, legAge, legMs, opacity, reducedMotion, pan, pinch, turnToPlace };
}
