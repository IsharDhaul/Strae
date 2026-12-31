import { View } from 'react-native';

import type { GlobeProps } from './props';

export { useGlobeCamera, type GlobeCamera } from './camera';
export type { GlobeHandle, GlobeProps } from './props';

// We only ship on iPhone, and the drawing package needs a large extra download in a browser. The
// web version keeps the globe's space empty so the rest of a screen can still be checked.
export function Globe({ width, height }: GlobeProps) {
  return <View style={{ width, height }} />;
}
