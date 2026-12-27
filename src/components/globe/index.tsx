// The night globe: city lights, a crescent of dawn, places been and wanted, and the plane flying
// past routes. DESIGN.md section 5. Home, onboarding and the route card all use this one.

import {
  Canvas,
  Fill,
  FilterMode,
  ImageShader,
  LinearGradient,
  MipmapMode,
  Picture,
  Rect,
  Shader,
  useImage,
  vec,
} from '@shopify/react-native-skia';
import { useCallback, useEffect, useImperativeHandle, useMemo } from 'react';
import { StyleSheet, useWindowDimensions, View, type AccessibilityActionEvent } from 'react-native';
import { GestureDetector, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';

import { colors } from '@/constants/colors';
import { size, space } from '@/constants/layout';
import { timings } from '@/constants/motion';
import type { City } from '@/lib/shapes';

import { makeEarth } from './earth';
import { makeArc, see, toVector, turnTo } from './geometry';
import { drawMarks, makeBrushes, type Mark } from './marks';
import type { GlobeProps } from './props';
import { describeGlobe, placeActions } from './spoken';
import { useGlobeMotion } from './use-globe-motion';

export type { GlobeHandle, GlobeProps } from './props';

const pictures = {
  land: require('@/assets/globe/land.jpg'),
  lights: require('@/assets/globe/lights.jpg'),
  glow: require('@/assets/globe/glow.jpg'),
};
const sampling = { filter: FilterMode.Linear, mipmap: MipmapMode.None };
const earth = makeEarth();
/** The screen's colour, and the same colour see-through */
const edgeColors = [colors.bg, `${colors.bg}00`];

/** Names on the globe follow the phone's text size, up to where they would cover it. */
const largestText = 1.6;
/** From the mock's Home screen */
const mockStart = { latitude: 37, longitude: -34 };
const mockSpin = 1.1;

export function Globe({
  ref,
  data,
  home = null,
  width,
  height,
  radius = Math.min(width, height) * 0.44,
  middle = height / 2,
  start = mockStart,
  spin = mockSpin,
  active = true,
  interactive = true,
  onLegChange,
  onPressCity,
}: GlobeProps) {
  const land = useImage(pictures.land);
  const lights = useImage(pictures.lights);
  const glow = useImage(pictures.glow);
  const isReady = land !== null && lights !== null && glow !== null;

  const { fontScale } = useWindowDimensions();
  const brushes = useMemo(() => makeBrushes(Math.min(largestText, fontScale)), [fontScale]);
  const legs = useMemo(() => legsOf(data), [data]);
  const arcs = useMemo(() => legs.map(({ from, to }) => makeArc(from, to)), [legs]);
  // There and back is one line.
  const routes = useMemo(() => {
    const seen = new Map(legs.map(({ from, to }, i) => [[from.id, to.id].sort().join(), arcs[i]]));
    return [...seen.values()];
  }, [arcs, legs]);
  const marks = useMemo(() => marksOf(data, home), [data, home]);
  const legEnds = useMemo(
    () => legs.map((leg) => [leg.to, leg.from].map(({ id }) => marks.findIndex(({ city }) => city?.id === id))),
    [legs, marks],
  );
  const nameWidths = useMemo(
    () => marks.map(({ name }) => (name === null ? 0 : brushes.font.measureText(name).width)),
    [brushes, marks],
  );

  const onLeg = useCallback(
    (index: number) => {
      if (legs[index]) onLegChange?.({ index, count: legs.length, ...legs[index] });
    },
    [legs, onLegChange],
  );
  useEffect(() => onLeg(0), [onLeg]);

  const { latitude, longitude, zoom, legIndex, legAge, legMs, opacity, reducedMotion, pan, pinch, turnToPlace } =
    useGlobeMotion({ start, radius, spin, legCount: legs.length, active: active && isReady, onLeg });

  useImperativeHandle(ref, () => ({ turnTo: (place) => scheduleOnUI(turnToPlace, place) }));

  const uniforms = useDerivedValue(() => {
    const [right, up, near] = turnTo({ latitude: latitude.get(), longitude: longitude.get() });
    return { middle: [width / 2, middle], radius: radius * zoom.get(), right, up, near };
  });

  const picture = useDerivedValue(() => {
    const arc = arcs[legIndex.get()];
    // With Reduce Motion the plane waits where the leg ends, and fades in there.
    const planeOpacity = reducedMotion ? Math.min(1, legAge.get() / (timings.reducedMotionFade * 1000)) : 1;
    const share = reducedMotion ? 1 : legAge.get() / legMs;
    return drawMarks(
      {
        width,
        height,
        x: width / 2,
        y: middle,
        radius: radius * zoom.get(),
        turn: turnTo({ latitude: latitude.get(), longitude: longitude.get() }),
        marks,
        nameWidths,
        routes,
        leg: arc ? { arc, share, planeOpacity } : null,
        namedFirst: legEnds[legIndex.get()] ?? [],
      },
      brushes,
    );
  });

  // Pinched in, the globe is bigger than its space. Its top and bottom fade out instead of being cut.
  const edgeOpacity = useDerivedValue(() => Math.min(1, (zoom.get() - 1) * 4));

  const press = (index: number) => {
    const city = marks[index]?.city;
    if (city) onPressCity?.(city);
  };

  const tap = useTapGesture({
    onActivate: (event) => {
      'worklet';
      if (!onPressCity) return;
      const turn = turnTo({ latitude: latitude.get(), longitude: longitude.get() });
      const shownRadius = radius * zoom.get();
      // The touch square starts at the globe's top left corner, not the picture's.
      let nearest = -1;
      let nearestDistance: number = size.touch / 2;
      marks.forEach(({ at, city }, index) => {
        const [x, y, z] = see(turn, at[0], at[1], at[2]);
        if (city === null || z < 0.1) return;
        const distance = Math.hypot(x * shownRadius + radius - event.x, radius - y * shownRadius - event.y);
        if (distance < nearestDistance) {
          nearest = index;
          nearestDistance = distance;
        }
      });
      const city = marks[nearest]?.city;
      if (!city) return;
      turnToPlace(city);
      scheduleOnRN(press, nearest);
    },
  });
  const gestures = useSimultaneousGestures(pan, pinch, tap);

  const shown = useSharedValue(0);
  useEffect(() => {
    if (isReady) shown.set(withTiming(1, { duration: timings.slowFade * 1000 }));
  }, [isReady, shown]);
  const fade = useAnimatedStyle(() => ({ opacity: shown.get() * opacity.get() }));

  const actions = onPressCity ? placeActions(marks) : [];
  const onAccessibilityAction = ({ nativeEvent }: AccessibilityActionEvent) => {
    const index = actions.findIndex(({ name }) => name === nativeEvent.actionName);
    const city = actions[index]?.city;
    if (!city) return;
    scheduleOnUI(turnToPlace, city);
    onPressCity?.(city);
  };

  const globe = (
    <Animated.View pointerEvents="none" style={[{ width, height }, fade]}>
      {isReady && (
        <Canvas style={{ width, height }}>
          <Fill>
            <Shader source={earth} uniforms={uniforms}>
              <ImageShader image={land} fit="none" tx="repeat" ty="clamp" sampling={sampling} />
              <ImageShader image={lights} fit="none" tx="repeat" ty="clamp" sampling={sampling} />
              <ImageShader image={glow} fit="none" tx="repeat" ty="clamp" sampling={sampling} />
            </Shader>
          </Fill>
          <Picture picture={picture} />
          <Rect x={0} y={0} width={width} height={space.s40} opacity={edgeOpacity}>
            <LinearGradient start={vec(0, 0)} end={vec(0, space.s40)} colors={edgeColors} />
          </Rect>
          <Rect x={0} y={height - space.s40} width={width} height={space.s40} opacity={edgeOpacity}>
            <LinearGradient start={vec(0, height)} end={vec(0, height - space.s40)} colors={edgeColors} />
          </Rect>
        </Canvas>
      )}
    </Animated.View>
  );

  if (!interactive) {
    return (
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {globe}
      </View>
    );
  }

  return (
    <View
      style={{ width, height }}
      accessible
      accessibilityRole="image"
      accessibilityLabel="Your globe"
      accessibilityValue={{ text: describeGlobe(data?.counts ?? null) }}
      accessibilityActions={actions.map(({ name, label }) => ({ name, label }))}
      onAccessibilityAction={onAccessibilityAction}>
      {globe}
      {/* Only the globe itself takes the finger, so a screen can still scroll from beside it. */}
      <GestureDetector gesture={gestures}>
        <View
          style={[
            styles.touch,
            { left: width / 2 - radius, top: middle - radius, width: radius * 2, height: radius * 2 },
          ]}
        />
      </GestureDetector>
    </View>
  );
}

/** Every hop between two cities of a trip, in the order the plane flies them. */
function legsOf(data: GlobeProps['data']): { from: City; to: City; pastTripId: string }[] {
  return (data?.routes ?? []).flatMap(({ cities, pastTripId }) =>
    cities.slice(1).map((to, i) => ({ from: cities[i], to, pastTripId })),
  );
}

function marksOf(data: GlobeProps['data'], home: GlobeProps['home']): Mark[] {
  const been = (data?.lights ?? []).map(({ city }): Mark => ({ kind: 'light', at: toVector(city), name: city.name, city }));
  // Somewhere been and wanted again is a light.
  const beenIds = new Set((data?.lights ?? []).map(({ city }) => city.id));
  const wanted = (data?.rings ?? [])
    .filter(({ id }) => !beenIds.has(id))
    .map((city): Mark => ({ kind: 'ring', at: toVector(city), name: null, city }));
  const own: Mark[] = home ? [{ kind: 'home', at: toVector(home), name: null, city: null }] : [];
  return [...been, ...wanted, ...own];
}

const styles = StyleSheet.create({
  touch: { position: 'absolute' },
});
