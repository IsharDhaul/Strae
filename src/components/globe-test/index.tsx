import Mapbox, { type MapState } from '@rnmapbox/maps';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EmptyState } from '@/components/ui/states';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { screenMargin } from '@/constants/layout';

import * as globe from './layers';
import { nightShape } from './night';

// Expo swaps this in from .env when it bundles, so it must be written out in full.
const token = process.env.EXPO_PUBLIC_MAPBOX_TOKEN?.trim() ?? '';
// Secret tokens start with "sk." and must never ship inside the app.
const tokenIsPublic = token.startsWith('pk.');

if (tokenIsPublic) {
  Mapbox.setAccessToken(token);
}

export function GlobeTest() {
  if (!tokenIsPublic) {
    return (
      <EmptyState
        title="Mapbox needs its public token"
        message='Set EXPO_PUBLIC_MAPBOX_TOKEN in the .env file on your Mac to the one that starts with "pk.", then stop the dev server and start it again.'
      />
    );
  }
  return <NightGlobe />;
}

function NightGlobe() {
  const insets = useSafeAreaInsets();
  const openedAt = useRef(0);
  const [center, setCenter] = useState(globe.start.center);
  const [seconds, setSeconds] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    openedAt.current = Date.now();
  }, []);

  const onCameraChanged = ({ properties }: MapState) => {
    const [longitude, latitude] = properties.center;
    setCenter([longitude, latitude]);
  };

  const onDrawn = () => {
    setSeconds((first) => first ?? (Date.now() - openedAt.current) / 1000);
  };

  return (
    <View style={styles.fill}>
      <Mapbox.MapView
        style={styles.fill}
        styleJSON={globe.emptyStyle}
        projection="globe"
        scaleBarEnabled={false}
        pitchEnabled={false}
        rotateEnabled={false}
        gestureSettings={{ panDecelerationFactor: globe.panDeceleration }}
        onCameraChanged={onCameraChanged}
        onDidFinishRenderingMapFully={onDrawn}
        onMapLoadingError={(payload) => setError(payload?.error ?? 'Mapbox gave no reason.')}>
        <Mapbox.Camera
          defaultSettings={{ centerCoordinate: globe.start.center, zoomLevel: globe.start.zoom }}
          minZoomLevel={globe.zoomRange.min}
          maxZoomLevel={globe.zoomRange.max}
        />
        <Mapbox.Atmosphere style={globe.atmosphere} />
        <Mapbox.RasterSource
          id="day"
          tileUrlTemplates={[globe.dayTiles]}
          tileSize={globe.tileSize}
          maxZoomLevel={globe.maxTileZoom}>
          <Mapbox.RasterLayer id="day-layer" style={globe.dayPaint} />
        </Mapbox.RasterSource>
        <Mapbox.ShapeSource id="night" shape={nightShape(center)}>
          <Mapbox.FillLayer id="night-layer" aboveLayerID="day-layer" style={globe.nightPaint} />
        </Mapbox.ShapeSource>
        <Mapbox.RasterSource
          id="lights"
          tileUrlTemplates={[globe.lightTiles]}
          tileSize={globe.tileSize}
          maxZoomLevel={globe.maxTileZoom}>
          <Mapbox.RasterLayer
            id="lights-layer"
            aboveLayerID="night-layer"
            style={globe.lightsPaint}
          />
        </Mapbox.RasterSource>
        <Mapbox.ShapeSource id="route" shape={globe.route}>
          <Mapbox.LineLayer
            id="route-layer"
            aboveLayerID="lights-layer"
            style={globe.routePaint}
          />
        </Mapbox.ShapeSource>
        <Mapbox.ShapeSource id="cities" shape={globe.cities}>
          <Mapbox.CircleLayer
            id="city-glow-layer"
            aboveLayerID="route-layer"
            style={globe.cityGlowPaint}
          />
          <Mapbox.CircleLayer
            id="city-layer"
            aboveLayerID="city-glow-layer"
            style={globe.cityPaint}
          />
        </Mapbox.ShapeSource>
      </Mapbox.MapView>
      <View pointerEvents="none" style={[styles.notes, { top: insets.top }]}>
        <Text type="title3">Globe test</Text>
        <Text type="footnote" color="ink3">
          {seconds === null ? 'Drawing' : `First drawn in ${seconds.toFixed(1)} s`}
        </Text>
        <Text type="footnote" color="ink3">
          Sample places. Earth imagery: NASA
        </Text>
        {error !== null && (
          <Text type="footnote" color="red">
            Mapbox: {error}
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.bg },
  notes: { position: 'absolute', left: screenMargin, right: screenMargin },
});
