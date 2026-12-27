import Mapbox from '@rnmapbox/maps';

// Expo swaps this in from .env when it bundles, so it must be written out in full.
const token = process.env.EXPO_PUBLIC_MAPBOX_TOKEN?.trim() ?? '';

/** False when the token is missing or secret. Secret ones start with "sk." and must never ship. */
export const hasMapToken = token.startsWith('pk.');

if (hasMapToken) Mapbox.setAccessToken(token);
