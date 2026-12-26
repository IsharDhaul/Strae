// What the test globe is made of: NASA's pictures, the sample places and route,
// and how each layer is coloured. Colours come from the Black scheme's tokens.

import type { RasterLayer } from '@rnmapbox/maps';
import type { ComponentProps } from 'react';

import { colors } from '@/constants/colors';
import { globeFriction } from '@/constants/motion';

import { greatCircle, shadeOpacity } from './night';

/** NASA's free picture service. Fine for a test. The real globe should carry its own pictures. */
const nasa = 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best';
export const dayTiles = `${nasa}/BlueMarble_ShadedRelief/default/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpeg`;
export const lightTiles = `${nasa}/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png`;
export const tileSize = 256;
export const maxTileZoom = 5;

export const start = { center: [-38, 30] as [number, number], zoom: 0.95 };
export const zoomRange = { min: 0.6, max: 4 };

/** Mapbox counts its slowdown per millisecond, and DESIGN.md per frame at 60 a second. */
export const panDeceleration = globeFriction ** (60 / 1000);

const lisbon: [number, number] = [-9.14, 38.72];
const newYork: [number, number] = [-74.0, 40.71];

/** Sample places, not anyone's trips. */
export const cities: GeoJSON.MultiPoint = {
  type: 'MultiPoint',
  coordinates: [lisbon, newYork, [12.5, 41.9], [-99.13, 19.43], [-7.99, 31.63]],
};

export const route: GeoJSON.LineString = {
  type: 'LineString',
  coordinates: greatCircle(newYork, lisbon),
};

function clear(hex: string, opacity: number) {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  return `rgba(${r}, ${g}, ${b}, ${opacity})`;
}

export const emptyStyle = JSON.stringify({
  version: 8,
  projection: { name: 'globe' },
  sources: {},
  layers: [{ id: 'ground', type: 'background', paint: { 'background-color': colors.bg3 } }],
});

export const atmosphere = {
  color: clear(colors.tide, 0.45),
  highColor: clear(colors.tide2, 0.35),
  spaceColor: colors.bg,
  horizonBlend: 0.03,
  starIntensity: 0,
};

export const dayPaint = {
  rasterSaturation: -0.7,
  rasterBrightnessMax: 1,
  rasterFadeDuration: 0,
};

export const nightPaint = {
  fillColor: colors.bg3,
  fillOpacity: shadeOpacity,
  fillAntialias: false,
};

/** Keeps only the lights from NASA's night picture, in bone, and drops its blue land and ice. */
export const lightsPaint: ComponentProps<typeof RasterLayer>['style'] = {
  rasterColorMix: [0.6, 0.6, -0.2, 0],
  rasterColorRange: [0, 1],
  rasterColor: [
    'interpolate',
    ['linear'],
    ['raster-value'],
    0.14,
    clear(colors.ink, 0),
    0.38,
    clear(colors.ink, 0.8),
    0.65,
    colors.ink,
  ],
  rasterFadeDuration: 0,
};

export const routePaint = { lineColor: colors.ink, lineOpacity: 0.78, lineWidth: 1.5 };

export const cityGlowPaint = {
  circleColor: colors.ink,
  circleRadius: 11,
  circleBlur: 1,
  circleOpacity: 0.6,
};

export const cityPaint = { circleColor: colors.ink, circleRadius: 3 };
