// In four: the four places the person ranked highest on the trip, as 2 by 2 photo tiles. Not in the
// mock: built from its written description. Words sit on a photo only over a bottom shade.

import { StyleSheet, View } from 'react-native';

import { Shade } from '@/components/trips/photo';
import { colors } from '@/constants/colors';
import type { CardNumber } from '@/lib/shapes';

import type { TripFacts } from './data';
import { PLACES_IN_FOUR } from './designs';
import { Mark, Mono, Photo, Serif } from './parts';
import { story } from './sizes';
import { monthYear, scoreOf, tripTitle } from './words';

const margin = 20;
const gap = 8;
const tile = { width: (story.width - margin * 2 - gap) / 2, height: 204, radius: 16 };

export function InFour({ facts, shown }: { facts: TripFacts; shown: CardNumber[] }) {
  const showsScores = shown.includes('score');
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Mark size={20} />
        <Mono size={7} color={colors.ink3} spaced={1.6}>
          IN FOUR
        </Mono>
      </View>
      <Serif size={36} lines={2} style={styles.title}>
        {tripTitle(facts.trip.name)}
      </Serif>
      {facts.trip.month !== null && (
        <Mono size={8} color={colors.ink2} spaced={1}>
          {monthYear(facts.trip.month)}
        </Mono>
      )}

      <View style={styles.grid}>
        {facts.places.slice(0, PLACES_IN_FOUR).map((place, index) => (
          <View key={`${place.name} ${index}`} style={styles.tile}>
            <Photo picture={place.picture} style={StyleSheet.absoluteFill} />
            <Shade from="top" color="bg3" opacity={0.4} />
            <Shade from="bottom" color="bg3" opacity={0.8} />
            <Serif size={30} style={styles.rank}>
              {String(index + 1)}
            </Serif>
            <View style={styles.foot}>
              <View style={styles.words}>
                <Serif size={16} lines={2}>
                  {place.name}
                </Serif>
                <Mono size={7} color={colors.ink2} spaced={0.8}>
                  {place.city.toUpperCase()}
                </Mono>
              </View>
              {showsScores && <Serif size={22}>{scoreOf(place.score)}</Serif>}
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    ...story,
    paddingHorizontal: margin,
    paddingTop: 84,
    backgroundColor: colors.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    marginTop: 14,
    marginBottom: 6,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap,
    marginTop: 22,
  },
  tile: {
    width: tile.width,
    height: tile.height,
    borderRadius: tile.radius,
    overflow: 'hidden',
    backgroundColor: colors.s2,
  },
  rank: {
    position: 'absolute',
    top: 8,
    left: 12,
  },
  foot: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 12,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 6,
  },
  words: {
    flex: 1,
    gap: 3,
  },
});
