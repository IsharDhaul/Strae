// A trip's day on a real map: Mapbox's dark style in our own greys, the way between stops, and the
// numbered stops. DESIGN.md section 5, "Maps".

import Mapbox from '@rnmapbox/maps';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { hasMapToken } from '@/components/map/token';
import type { MapPin, TripMapProps } from '@/components/map/trip-map-types';
import { MapNote } from '@/components/map/map-note';
import { PressScale } from '@/components/ui/press-scale';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { radius, screenMargin, size, space } from '@/constants/layout';
import { springs } from '@/constants/motion';

/** From the edge of the screen to the outermost pins. */
const SIDE_ROOM = space.s40;

export function TripMap({ pins, routes, bounds, padding, creditsBottom, onPressPin }: TripMapProps) {
  const reducedMotion = useReducedMotion();
  const [hasFailed, setHasFailed] = useState(false);
  const ways = useMemo(
    (): GeoJSON.FeatureCollection => ({
      type: 'FeatureCollection',
      features: routes.map((coordinates) => ({
        type: 'Feature',
        properties: {},
        geometry: { type: 'LineString', coordinates },
      })),
    }),
    [routes],
  );
  const { top, bottom } = padding;
  const cameraPadding = useMemo(
    () => ({ paddingTop: top, paddingBottom: bottom, paddingLeft: SIDE_ROOM, paddingRight: SIDE_ROOM }),
    [top, bottom],
  );

  if (!hasMapToken) {
    return <MapNote>The map needs a public Mapbox token in .env. The plan works without it.</MapNote>;
  }

  const creditsAt = creditsBottom + space.s8;
  return (
    <View style={styles.map}>
      <Mapbox.MapView
        style={styles.map}
        styleURL={Mapbox.StyleURL.Dark}
        scaleBarEnabled={false}
        compassEnabled={false}
        pitchEnabled={false}
        rotateEnabled={false}
        // Mapbox's terms ask for its logo and this button. The words beside them are DESIGN.md's.
        logoPosition={{ bottom: creditsAt, left: space.s16 }}
        attributionPosition={{ bottom: creditsAt, right: space.s8 }}
        onMapLoadingError={() => setHasFailed(true)}
        onDidFinishLoadingMap={() => setHasFailed(false)}>
        <Mapbox.Camera
          bounds={bounds}
          padding={cameraPadding}
          animationMode="easeTo"
          animationDuration={reducedMotion ? 0 : springs.globe.duration * 1000}
        />
        <Mapbox.BackgroundLayer id="land" existing style={{ backgroundColor: colors.s1 }} />
        <Mapbox.FillLayer id="water" existing style={{ fillColor: colors.bg3 }} />
        <Mapbox.LineLayer id="waterway" existing style={{ lineColor: colors.bg3 }} />
        <Mapbox.FillLayer id="building" existing style={{ fillColor: colors.s2 }} />
        <Mapbox.SymbolLayer id="settlement-subdivision-label" existing style={{ textColor: colors.ink3 }} />
        <Mapbox.SymbolLayer id="water-line-label" existing style={{ textColor: colors.ink3 }} />
        <Mapbox.SymbolLayer id="water-point-label" existing style={{ textColor: colors.ink3 }} />
        {/* Other places' names would compete with the stops. */}
        <Mapbox.SymbolLayer id="poi-label" existing style={{ visibility: 'none' }} />
        <Mapbox.ShapeSource id="trip-ways" shape={ways}>
          <Mapbox.LineLayer
            id="trip-ways-line"
            style={{ lineColor: colors.ink, lineWidth: 3, lineCap: 'round', lineJoin: 'round' }}
          />
        </Mapbox.ShapeSource>
        {pins.map((pin) => (
          <Mapbox.MarkerView key={pin.id} coordinate={pin.at} allowOverlap>
            <Pin pin={pin} onPress={() => onPressPin(pin.id)} />
          </Mapbox.MarkerView>
        ))}
      </Mapbox.MapView>
      <Text type="caption2" color="ink3" style={[styles.credit, { bottom: creditsAt + space.s4 }]}>
        © OpenStreetMap
      </Text>
      {hasFailed && <MapNote>The map didn’t load. The plan below is up to date.</MapNote>}
    </View>
  );
}

function Pin({ pin, onPress }: { pin: MapPin; onPress: () => void }) {
  const disc = (
    <View style={[styles.disc, pin.isHidden && styles.hiddenDisc]}>
      <Text type="footnoteStrong" color={pin.isHidden ? 'ink2' : 'bg'} allowFontScaling={false}>
        {pin.number}
      </Text>
    </View>
  );
  if (pin.isHidden) {
    return (
      <View accessible accessibilityLabel={pin.label} style={styles.touch}>
        {disc}
      </View>
    );
  }
  return (
    <PressScale accessibilityLabel={pin.label} onPress={onPress} style={styles.touch}>
      {disc}
    </PressScale>
  );
}

/** Drawn at 26, with a 3 pt ring of water around it. */
const DISC = 26;
const RING = 3;

const styles = StyleSheet.create({
  map: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.bg,
  },
  credit: {
    position: 'absolute',
    // Left of Mapbox's own button.
    right: screenMargin + space.s16,
    pointerEvents: 'none',
  },
  touch: {
    width: size.touch,
    height: size.touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disc: {
    width: DISC + RING * 2,
    height: DISC + RING * 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.capsule,
    borderWidth: RING,
    borderColor: colors.bg3,
    backgroundColor: colors.ink,
  },
  hiddenDisc: {
    backgroundColor: colors.s3,
  },
});
