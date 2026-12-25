import { MapMessage } from './map-message';

// @rnmapbox/maps needs an extra package to run in a browser, and we only ship
// on iPhone, so the web version never imports it.
export function MapTest() {
  return (
    <MapMessage
      title="The map only runs on iPhone"
      body="Open this screen in Strae's development build to see it."
    />
  );
}
