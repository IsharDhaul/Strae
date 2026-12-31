import { Airplane } from 'phosphor-react-native/src/icons/Airplane';
import { Boat } from 'phosphor-react-native/src/icons/Boat';
import { Bus } from 'phosphor-react-native/src/icons/Bus';
import { Car } from 'phosphor-react-native/src/icons/Car';
import { PersonSimpleWalk } from 'phosphor-react-native/src/icons/PersonSimpleWalk';
import { Train } from 'phosphor-react-native/src/icons/Train';
import { Tram } from 'phosphor-react-native/src/icons/Tram';

import { colors, type ColorName } from '@/constants/colors';
import type { TransportMode } from '@/lib/shapes';

const icons = { walk: PersonSimpleWalk, transit: Tram, train: Train, bus: Bus, car: Car, boat: Boat, plane: Airplane };

export function ModeIcon({ mode, size, color }: { mode: TransportMode; size: number; color: ColorName }) {
  const Icon = icons[mode];
  return <Icon size={size} color={colors[color]} />;
}
