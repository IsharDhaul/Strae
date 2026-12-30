// The map the reveal is filmed on. It takes orders for the camera and draws the way travelled in
// bone, the traveller as one dot at its head, and the places reached. Everything is drawn by the map
// itself, not as views laid over it, so it stays in step with a moving, leaning camera.

import Mapbox from '@rnmapbox/maps';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MapStyle } from '@/components/map/map-style';
import type { Point } from '@/components/map/route-line';
import { hasMapToken } from '@/components/map/token';
import type { Move } from '@/components/reveal/film';
import type { RevealMapProps } from '@/components/reveal/reveal-map-types';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { screenMargin, space } from '@/constants/layout';

export function RevealMap({ move, moveIndex, frame, credits, onReady, onFailed }: RevealMapProps) {
  const { top, bottom } = useSafeAreaInsets();
  const camera = useRef<Mapbox.Camera>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [first] = useState(move);

  useEffect(() => {
    // With no token there is no map to travel.
    if (!hasMapToken) onFailed();
  }, [onFailed]);

  useEffect(() => {
    if (isLoaded) camera.current?.setCamera(orderFor(move));
    // `moveIndex` names the order. The same order must not start twice.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moveIndex, isLoaded]);

  if (!hasMapToken) return null;

  const edge = credits === 'top' ? { top: top + space.s8 } : { bottom: bottom + space.s8 };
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
        // Mapbox's terms ask for its logo and this button.
        logoPosition={{ ...edge, left: space.s16 }}
        attributionPosition={{ ...edge, right: space.s8 }}
        onMapLoadingError={onFailed}
        onDidFinishLoadingMap={() => {
          setIsLoaded(true);
          onReady();
        }}>
        <Mapbox.Camera ref={camera} defaultSettings={orderFor({ ...first, ms: 0, curve: 'cut' })} />
        <MapStyle />
        {/* Road and station names would talk over the reveal's own words. */}
        <Mapbox.SymbolLayer id="road-label" existing style={{ visibility: 'none' }} />
        <Mapbox.SymbolLayer id="transit-label" existing style={{ visibility: 'none' }} />
        {frame.raised > 0 && (
          <Mapbox.FillExtrusionLayer
            id="reveal-raised"
            sourceID="composite"
            sourceLayerID="building"
            minZoomLevel={14}
            maxZoomLevel={22}
            filter={['==', ['get', 'extrude'], 'true']}
            style={{
              fillExtrusionColor: colors.s2,
              fillExtrusionHeight: ['get', 'height'],
              fillExtrusionBase: ['get', 'min_height'],
              fillExtrusionOpacity: frame.raised,
              fillExtrusionVerticalGradient: false,
            }}
          />
        )}
        <Mapbox.ShapeSource id="reveal-faint" shape={lines(frame.faint.filter((faint) => !faint.isDashed).map(({ line }) => line))}>
          <Mapbox.LineLayer id="reveal-faint-line" style={faintStyle} />
        </Mapbox.ShapeSource>
        <Mapbox.ShapeSource id="reveal-dashed" shape={lines(frame.faint.filter((faint) => faint.isDashed).map(({ line }) => line))}>
          {/* A boat's way is dashed, as the mock draws it. */}
          <Mapbox.LineLayer id="reveal-dashed-line" style={{ ...faintStyle, lineDasharray: [1, 2] }} />
        </Mapbox.ShapeSource>
        <Mapbox.ShapeSource id="reveal-drawn" shape={lines(frame.drawn)}>
          <Mapbox.LineLayer
            id="reveal-drawn-line"
            style={{ lineColor: colors.ink, lineWidth: 3, lineCap: 'round', lineJoin: 'round' }}
          />
        </Mapbox.ShapeSource>
        <Mapbox.ShapeSource id="reveal-dots" shape={points(frame.dots.map(({ at }) => at))}>
          <Mapbox.CircleLayer
            id="reveal-dots-circle"
            style={{ circleRadius: 4, circleColor: colors.ink, circleStrokeWidth: 2, circleStrokeColor: colors.bg3 }}
          />
        </Mapbox.ShapeSource>
        <Mapbox.ShapeSource id="reveal-head" shape={points(frame.head ? [frame.head] : [])}>
          <Mapbox.CircleLayer
            id="reveal-head-circle"
            style={{ circleRadius: 6, circleColor: colors.ink, circleStrokeWidth: 3, circleStrokeColor: colors.bg3 }}
          />
        </Mapbox.ShapeSource>
      </Mapbox.MapView>
      <Text type="caption2" color="ink3" style={[styles.credit, edge]}>
        © OpenStreetMap
      </Text>
    </View>
  );
}

function orderFor({ to, ms, curve }: Move) {
  return {
    centerCoordinate: to.center,
    zoomLevel: to.zoom,
    pitch: to.pitch,
    heading: to.heading,
    padding: {
      paddingTop: to.padding.top,
      paddingBottom: to.padding.bottom,
      paddingLeft: to.padding.side,
      paddingRight: to.padding.side,
    },
    animationDuration: curve === 'cut' ? 0 : ms,
    animationMode: curve === 'linear' ? ('linearTo' as const) : curve === 'ease' ? ('easeTo' as const) : ('moveTo' as const),
  };
}

const faintStyle = { lineColor: colors.ink3, lineOpacity: 0.5, lineWidth: 2 };

const lines = (all: Point[][]): GeoJSON.FeatureCollection => ({
  type: 'FeatureCollection',
  features: all
    .filter((coordinates) => coordinates.length > 1)
    .map((coordinates) => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates } })),
});

const points = (all: Point[]): GeoJSON.FeatureCollection => ({
  type: 'FeatureCollection',
  features: all.map((coordinates) => ({ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates } })),
});

const styles = StyleSheet.create({
  fill: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.bg,
  },
  credit: {
    position: 'absolute',
    // Left of Mapbox's own button.
    right: screenMargin + space.s16,
    marginVertical: space.s4,
    pointerEvents: 'none',
  },
});
