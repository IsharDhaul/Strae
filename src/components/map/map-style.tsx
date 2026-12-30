// Mapbox's dark style in our own greys (DESIGN.md section 5, "Maps"). Goes inside a MapView.

import Mapbox from '@rnmapbox/maps';

import { colors } from '@/constants/colors';

export function MapStyle() {
  return (
    <>
      <Mapbox.BackgroundLayer id="land" existing style={{ backgroundColor: colors.s1 }} />
      <Mapbox.FillLayer id="water" existing style={{ fillColor: colors.bg3 }} />
      <Mapbox.LineLayer id="waterway" existing style={{ lineColor: colors.bg3 }} />
      <Mapbox.FillLayer id="building" existing style={{ fillColor: colors.s2 }} />
      <Mapbox.SymbolLayer id="settlement-subdivision-label" existing style={{ textColor: colors.ink3 }} />
      <Mapbox.SymbolLayer id="water-line-label" existing style={{ textColor: colors.ink3 }} />
      <Mapbox.SymbolLayer id="water-point-label" existing style={{ textColor: colors.ink3 }} />
      {/* Other places' names would compete with the stops. */}
      <Mapbox.SymbolLayer id="poi-label" existing style={{ visibility: 'none' }} />
    </>
  );
}
