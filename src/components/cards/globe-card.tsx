// Your globe: the night globe with lights on the cities visited and rings on the places wanted,
// over the counts. It is the app's one globe (src/components/globe), held still. Not in the mock:
// built from its written description. Home is never marked on it, because the card is shown to others.

import { StyleSheet, View } from 'react-native';

import { Globe } from '@/components/globe';
import { colors } from '@/constants/colors';
import type { CardNumber } from '@/lib/shapes';

import type { CardsData } from './data';
import { Mark, Mono, Plain, Serif } from './parts';
import { story } from './sizes';
import { counted, firstName } from './words';

type Props = { globe: CardsData['globe']; shown: CardNumber[]; name: string; active: boolean };

const space = { height: 380, radius: 156 };

export function GlobeCard({ globe, shown, name, active }: Props) {
  const { counts } = globe;
  const numbers: [string, string][] = [];
  if (shown.includes('cities')) {
    numbers.push([counted(counts.cities), counts.cities === 1 ? 'city' : 'cities']);
    numbers.push([counted(counts.countries), counts.countries === 1 ? 'country' : 'countries']);
  }
  if (shown.includes('days') && counts.daysAway !== null) {
    numbers.push([counted(counts.daysAway), counts.daysAway === 1 ? 'day away' : 'days away']);
  }
  // Facing the place they went last, so the lights are in view.
  const facing = globe.lights[0]?.city;

  return (
    <View style={styles.card}>
      <View style={styles.globe}>
        <Globe
          // The lights and rings only: a route would start at where they live.
          data={{ ...globe, routes: [] }}
          width={story.width}
          height={space.height}
          radius={space.radius}
          start={facing && { latitude: facing.latitude, longitude: facing.longitude }}
          spin={0}
          plane={false}
          names={0}
          interactive={false}
          active={active}
        />
      </View>

      <View style={styles.under}>
        <Mark size={20} />
        <Serif size={36} lines={2} style={styles.title}>
          {`${firstName(name)}’s globe`}
        </Serif>
        {numbers.length > 0 && (
          <View style={styles.numbers}>
            {numbers.map(([value, label]) => (
              <View key={label}>
                <Serif size={34}>{value}</Serif>
                <Plain size={12} color={colors.ink3}>
                  {label}
                </Plain>
              </View>
            ))}
          </View>
        )}
        <View style={styles.key}>
          <View style={styles.light} />
          <Mono size={7} color={colors.ink3} spaced={1}>
            BEEN
          </Mono>
          <View style={styles.ring} />
          <Mono size={7} color={colors.ink3} spaced={1}>
            WANT TO GO
          </Mono>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    ...story,
    backgroundColor: colors.bg,
  },
  globe: {
    marginTop: 56,
    height: space.height,
  },
  under: {
    paddingHorizontal: 24,
  },
  title: {
    marginTop: 8,
  },
  numbers: {
    flexDirection: 'row',
    gap: 28,
    marginTop: 14,
  },
  key: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 18,
  },
  light: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.ink,
  },
  ring: {
    width: 8,
    height: 8,
    marginLeft: 10,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: colors.ink,
  },
});
