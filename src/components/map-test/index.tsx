import Mapbox from '@rnmapbox/maps';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { EmptyState } from '@/components/ui/states';
import { colors } from '@/constants/colors';

// Expo swaps this in from .env when it bundles, so it must be written out in full.
const token = process.env.EXPO_PUBLIC_MAPBOX_TOKEN?.trim() ?? '';
// Secret tokens start with "sk." and must never ship inside the app.
const tokenIsPublic = token.startsWith('pk.');

if (tokenIsPublic) {
  Mapbox.setAccessToken(token);
}

export function MapTest() {
  const [error, setError] = useState<string | null>(null);

  if (!token) {
    return (
      <EmptyState
        title="Mapbox token is missing"
        message="Add EXPO_PUBLIC_MAPBOX_TOKEN to the .env file on your Mac, then stop the dev server and start it again."
      />
    );
  }

  if (!tokenIsPublic) {
    return (
      <EmptyState
        title="That is not a public Mapbox token"
        message='EXPO_PUBLIC_MAPBOX_TOKEN must start with "pk.". Change it in .env, then stop the dev server and start it again.'
      />
    );
  }

  return (
    <View style={styles.fill}>
      <Mapbox.MapView
        style={styles.fill}
        styleURL={Mapbox.StyleURL.Dark}
        projection="globe"
        scaleBarEnabled={false}
        onMapLoadingError={(payload) => setError(payload?.error ?? 'Mapbox gave no reason.')}
        onDidFinishLoadingMap={() => setError(null)}>
        <Mapbox.Camera defaultSettings={{ centerCoordinate: [-73.98, 40.75], zoomLevel: 2 }} />
      </Mapbox.MapView>
      {error !== null && (
        <View style={[StyleSheet.absoluteFill, styles.error]}>
          <EmptyState title="The map did not load" message={error} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  error: { backgroundColor: colors.bg },
});
