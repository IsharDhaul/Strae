// The map the reveal travels over: the way still to go, faint, the way travelled, in bone, and
// whatever is travelling it.

import Mapbox from '@rnmapbox/maps';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { MapStyle } from '@/components/map/map-style';
import type { Point } from '@/components/map/route-line';
import { hasMapToken } from '@/components/map/token';
import { ModeIcon } from '@/components/reveal/mode-icon';
import type { RevealMapProps } from '@/components/reveal/reveal-map-types';
import { travelled, type RevealPin } from '@/components/reveal/scenes';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { radius, size, space } from '@/constants/layout';
import { springs } from '@/constants/motion';

export function RevealMap({ scene, hop, drawMs, hasArrived, onReady, onFailed }: RevealMapProps) {
  useEffect(() => {
    // With no token there is no map to travel.
    if (!hasMapToken) onFailed();
  }, [onFailed]);

  if (!hasMapToken) return null;

  return (
    <View style={styles.fill}>
      <Mapbox.MapView
        style={styles.fill}
        styleURL={Mapbox.StyleURL.Dark}
        scaleBarEnabled={false}
        compassEnabled={false}
        scrollEnabled={false}
        zoomEnabled={false}
        pitchEnabled={false}
        rotateEnabled={false}
        logoPosition={{ bottom: CREDITS, left: space.s16 }}
        attributionPosition={{ bottom: CREDITS, right: space.s8 }}
        onMapLoadingError={onFailed}
        onDidFinishLoadingMap={onReady}>
        <Mapbox.Camera
          bounds={scene.bounds}
          padding={padding}
          animationMode="easeTo"
          animationDuration={springs.globe.duration * 1000}
        />
        <MapStyle />
        {/* A new scene gets new sources, so nothing of the last one is left behind. */}
        <Way key={scene.id} scene={scene} hop={hop} drawMs={drawMs} hasArrived={hasArrived} />
      </Mapbox.MapView>
      <Text type="caption2" color="ink3" style={styles.credit}>
        © OpenStreetMap
      </Text>
    </View>
  );
}

function Way({ scene, hop, drawMs, hasArrived }: Pick<RevealMapProps, 'scene' | 'hop' | 'drawMs' | 'hasArrived'>) {
  const share = useShare(hop, drawMs, hasArrived);
  const line = scene.hops[hop]?.line ?? null;
  const done = scene.hops.slice(0, hop).flatMap((earlier) => (earlier.line ? [earlier.line] : []));
  const now = line && share > 0 ? travelled(line, share) : null;
  // Where the traveller is: along the line, or at the last place reached when there is no line.
  const at: Point | undefined = now?.at(-1) ?? line?.[0] ?? scene.pins[hop]?.at ?? scene.pins[0]?.at;

  return (
    <>
      <Mapbox.ShapeSource id={`${scene.id}-ahead`} shape={lines(scene.hops.flatMap((h) => (h.line ? [h.line] : [])))}>
        <Mapbox.LineLayer
          id={`${scene.id}-ahead-line`}
          style={{
            lineColor: colors.ink3,
            lineOpacity: 0.5,
            lineWidth: 2,
            // A boat's way is dashed, as the mock draws it.
            ...(scene.mode === 'boat' && { lineDasharray: [1, 2] }),
          }}
        />
      </Mapbox.ShapeSource>
      <Mapbox.ShapeSource id={`${scene.id}-done`} shape={lines(now ? [...done, now] : done)}>
        <Mapbox.LineLayer
          id={`${scene.id}-done-line`}
          style={{ lineColor: colors.ink, lineWidth: 3, lineCap: 'round', lineJoin: 'round' }}
        />
      </Mapbox.ShapeSource>
      {scene.pins.map((pin) => (
        <Mapbox.MarkerView key={pin.id} coordinate={pin.at} allowOverlap>
          <Pin pin={pin} />
        </Mapbox.MarkerView>
      ))}
      {at && (
        <Mapbox.MarkerView key="traveller" coordinate={at} allowOverlap>
          <View style={styles.traveller}>
            <ModeIcon mode={scene.mode} size={size.iconSmall} color="bg" />
          </View>
        </Mapbox.MarkerView>
      )}
    </>
  );
}

/** How far along the current stretch we are, 0 to 1, at a constant speed (DESIGN.md section 6). */
function useShare(hop: number, drawMs: number, hasArrived: boolean): number {
  const [drawn, setDrawn] = useState({ hop, share: 0 });

  useEffect(() => {
    if (drawMs === 0 || hasArrived) return;
    let frame = 0;
    const began = Date.now();
    const step = () => {
      const share = Math.min(1, (Date.now() - began) / drawMs);
      setDrawn({ hop, share });
      if (share < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [hop, drawMs, hasArrived]);

  if (hasArrived) return 1;
  return drawMs > 0 && drawn.hop === hop ? drawn.share : 0;
}

const lines = (all: Point[][]): GeoJSON.FeatureCollection => ({
  type: 'FeatureCollection',
  features: all.map((coordinates) => ({
    type: 'Feature',
    properties: {},
    geometry: { type: 'LineString', coordinates },
  })),
});

function Pin({ pin }: { pin: RevealPin }) {
  if (pin.number !== null) {
    return (
      <View style={styles.disc}>
        <Text type="footnoteStrong" color="bg" allowFontScaling={false}>
          {pin.number}
        </Text>
      </View>
    );
  }
  return (
    <View style={styles.end}>
      <View style={styles.dot} />
      <Text type="caption2" allowFontScaling={false} numberOfLines={1} style={styles.endName}>
        {pin.name}
      </Text>
    </View>
  );
}

/** Above the caption card. */
const CREDITS = 180;
/** Room round the way for its names, and below for the card. */
const padding = { paddingTop: 120, paddingBottom: 260, paddingLeft: 56, paddingRight: 56 };
const DISC = 32;
const DOT = 14;
const TRAVELLER = 40;
const END_WIDTH = 140;

const styles = StyleSheet.create({
  fill: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.bg,
  },
  credit: {
    position: 'absolute',
    bottom: CREDITS + space.s4,
    right: space.s40,
  },
  disc: {
    width: DISC,
    height: DISC,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.capsule,
    borderWidth: 3,
    borderColor: colors.bg3,
    backgroundColor: colors.ink,
  },
  end: {
    width: END_WIDTH,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    width: DOT,
    height: DOT,
    borderRadius: radius.capsule,
    borderWidth: 2,
    borderColor: colors.bg3,
    backgroundColor: colors.ink,
  },
  // Under the dot, so the dot stays on the point.
  endName: {
    position: 'absolute',
    top: 32,
  },
  traveller: {
    width: TRAVELLER,
    height: TRAVELLER,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.capsule,
    backgroundColor: colors.tide,
  },
});
