// The route of a finished trip on a real map (mock 2.5): a dot and a name for each city, joined by a
// dotted line, because how the person travelled between them isn't kept.

import Mapbox from '@rnmapbox/maps';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { MapNote } from '@/components/map/map-note';
import { boundsOf, type Point } from '@/components/map/route-line';
import { hasMapToken } from '@/components/map/token';
import { colors } from '@/constants/colors';
import { space } from '@/constants/layout';
import type { City } from '@/lib/shapes';

export function PastTripMap({ cities }: { cities: City[] }) {
  const points = useMemo(() => cities.map((city): Point => [city.longitude, city.latitude]), [cities]);
  const bounds = useMemo(() => boundsOf(points, 0.4), [points]);
  const names = useMemo(
    (): GeoJSON.FeatureCollection => ({
      type: 'FeatureCollection',
      features: cities.map((city, index) => ({
        type: 'Feature',
        properties: { name: city.name },
        geometry: { type: 'Point', coordinates: points[index] },
      })),
    }),
    [cities, points],
  );
  const way = useMemo(
    (): GeoJSON.Feature => ({
      type: 'Feature',
      properties: {},
      geometry: { type: 'LineString', coordinates: points },
    }),
    [points],
  );

  if (!hasMapToken || !bounds) return <MapNote>The map needs a public Mapbox token in .env.</MapNote>;
  return (
    <View style={styles.map} accessible accessibilityLabel={`Map of ${cities.map((city) => city.name).join(', ')}`}>
      <Mapbox.MapView
        style={styles.map}
        styleURL={Mapbox.StyleURL.Dark}
        scaleBarEnabled={false}
        compassEnabled={false}
        // A picture of the route, so a finger on it scrolls the page.
        scrollEnabled={false}
        zoomEnabled={false}
        pitchEnabled={false}
        rotateEnabled={false}
        logoPosition={{ bottom: space.s40, left: space.s16 }}
        attributionPosition={{ bottom: space.s40, right: space.s8 }}>
        <Mapbox.Camera
          bounds={bounds}
          padding={{ paddingTop: space.s56 * 2, paddingBottom: space.s56 + space.s24, paddingLeft: space.s56, paddingRight: space.s56 }}
          animationDuration={0}
        />
        <Mapbox.BackgroundLayer id="land" existing style={{ backgroundColor: colors.s1 }} />
        <Mapbox.FillLayer id="water" existing style={{ fillColor: colors.bg3 }} />
        <Mapbox.LineLayer id="waterway" existing style={{ lineColor: colors.bg3 }} />
        {/* The map's own names would compete with the trip's. */}
        <Mapbox.SymbolLayer id="poi-label" existing style={{ visibility: 'none' }} />
        <Mapbox.SymbolLayer id="settlement-major-label" existing style={{ visibility: 'none' }} />
        <Mapbox.SymbolLayer id="settlement-minor-label" existing style={{ visibility: 'none' }} />
        <Mapbox.SymbolLayer id="country-label" existing style={{ visibility: 'none' }} />
        <Mapbox.SymbolLayer id="state-label" existing style={{ visibility: 'none' }} />
        {points.length > 1 && (
          <Mapbox.ShapeSource id="past-way" shape={way}>
            <Mapbox.LineLayer
              id="past-way-line"
              style={{ lineColor: colors.ink, lineWidth: 2, lineDasharray: [0.1, 2.5], lineCap: 'round' }}
            />
          </Mapbox.ShapeSource>
        )}
        <Mapbox.ShapeSource id="past-cities" shape={names}>
          <Mapbox.CircleLayer
            id="past-city-dots"
            style={{ circleRadius: 5, circleColor: colors.ink, circleStrokeWidth: 2.5, circleStrokeColor: colors.bg3 }}
          />
          <Mapbox.SymbolLayer
            id="past-city-names"
            style={{
              textField: ['get', 'name'],
              textSize: 11,
              textColor: colors.ink,
              textHaloColor: colors.bg3,
              textHaloWidth: 1.5,
              textOffset: [0, 1.2],
            }}
          />
        </Mapbox.ShapeSource>
      </Mapbox.MapView>
    </View>
  );
}

const styles = StyleSheet.create({
  map: { flex: 1 },
});
