// The map only runs on iPhone. A browser gets the reveal's own drawing on bare ground, seen from
// straight above, so its order, timing and words can be checked there. The lean of the camera and
// the map itself can't.

import { useEffect } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Polyline } from 'react-native-svg';

import type { Point } from '@/components/map/route-line';
import type { Camera } from '@/components/reveal/film';
import type { RevealMapProps } from '@/components/reveal/reveal-map-types';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { screenMargin, space } from '@/constants/layout';

export function RevealMap({ camera, frame, onReady }: RevealMapProps) {
  const { width, height } = useWindowDimensions();
  useEffect(onReady, [onReady]);

  const at = (point: Point) => onScreen(point, camera, width, height);
  const path = (line: Point[]) => line.map((point) => at(point).join(',')).join(' ');

  return (
    <View style={styles.ground}>
      <Svg width={width} height={height}>
        {frame.faint.map(({ line, isDashed }, index) => (
          <Polyline
            key={index}
            points={path(line)}
            fill="none"
            stroke={colors.ink3}
            strokeOpacity={0.5}
            strokeWidth={2}
            strokeDasharray={isDashed ? '2 4' : undefined}
          />
        ))}
        {frame.drawn.map((line, index) => (
          <Polyline
            key={index}
            points={path(line)}
            fill="none"
            stroke={colors.ink}
            strokeWidth={3}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
        {frame.dots.map((dot) => (
          <Circle key={dot.id} cx={at(dot.at)[0]} cy={at(dot.at)[1]} r={4} fill={colors.ink} stroke={colors.bg3} strokeWidth={2} />
        ))}
        {frame.head && (
          <Circle cx={at(frame.head)[0]} cy={at(frame.head)[1]} r={6} fill={colors.ink} stroke={colors.bg3} strokeWidth={3} />
        )}
      </Svg>
      <Text type="caption2" color="ink3" style={styles.note}>
        The map only runs on iPhone.
      </Text>
    </View>
  );
}

const mercator = ([longitude, latitude]: Point): Point => [
  (longitude + 180) / 360,
  (1 - Math.log(Math.tan(Math.PI / 4 + (latitude * Math.PI) / 360)) / Math.PI) / 2,
];

function onScreen(point: Point, { center, zoom, heading, padding }: Camera, width: number, height: number): Point {
  const world = 512 * 2 ** zoom;
  const [x, y] = mercator(point);
  const [cx, cy] = mercator(center);
  const turn = (-heading * Math.PI) / 180;
  const [dx, dy] = [(x - cx) * world, (y - cy) * world];
  return [
    width / 2 + dx * Math.cos(turn) - dy * Math.sin(turn),
    padding.top + (height - padding.top - padding.bottom) / 2 + dx * Math.sin(turn) + dy * Math.cos(turn),
  ];
}

const styles = StyleSheet.create({
  ground: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.s1,
  },
  note: {
    position: 'absolute',
    right: screenMargin,
    bottom: space.s8,
  },
});
