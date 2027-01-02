// The title card: the trip as the opening title of a film. One wide photo, three places as the cast,
// and a credits block. Not in the mock: built from its written description. No studio is named.

import { StyleSheet, View } from 'react-native';

import { colors } from '@/constants/colors';
import type { CardNumber } from '@/lib/shapes';

import type { TripFacts } from './data';
import { PLACES_IN_CAST } from './designs';
import { Mark, Mono, Photo, Serif } from './parts';
import { story } from './sizes';
import { counted, firstName, longMonth, tripTitle } from './words';

type Props = { facts: TripFacts; shown: CardNumber[]; name: string };

export function TitleCard({ facts, shown, name }: Props) {
  const { trip } = facts;
  // The places they ranked, best first, and then the trip's cities in the order visited.
  const cast = [...new Set([...facts.places.map((place) => place.name), ...trip.stops.map((stop) => stop.city.name)])].slice(0, PLACES_IN_CAST);

  const credits = [facts.decidedBy === 'group-vote' ? 'DIRECTED BY A GROUP VOTE' : `DIRECTED BY ${firstName(name).toUpperCase()}`];
  if (shown.includes('photos') && facts.photoCount !== null) {
    credits.push(`SHOT ON ${counted(facts.photoCount)} ${facts.photoCount === 1 ? 'PHOTO' : 'PHOTOS'}`);
  }
  if (shown.includes('days') && trip.days !== null) credits.push(`RUNNING TIME ${trip.days} ${trip.days === 1 ? 'DAY' : 'DAYS'}`);

  return (
    <View style={styles.card}>
      <View style={styles.presents}>
        <Mark size={17} />
        <Mono size={7} color={colors.ink2} spaced={2.4}>
          PRESENTS
        </Mono>
      </View>

      {/* Without a photo the title stands alone, as a plain title card does. */}
      {facts.cover !== null && <Photo picture={facts.cover} style={styles.still} />}

      <Serif size={46} lines={3} style={styles.title}>
        {tripTitle(trip.name)}
      </Serif>

      <Mono size={7} color={colors.ink3} spaced={2.4} style={styles.starring}>
        STARRING
      </Mono>
      {cast.map((place, index) => (
        <Serif key={`${place} ${index}`} size={18} style={styles.centered}>
          {place}
        </Serif>
      ))}

      <View style={styles.credits}>
        {credits.map((line) => (
          <Mono key={line} size={7.5} spaced={1.8} style={styles.centered}>
            {line}
          </Mono>
        ))}
        {trip.month !== null && (
          <Mono size={7} color={colors.ink3} spaced={1.8} style={styles.released}>
            {longMonth(trip.month).toUpperCase()}
          </Mono>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    ...story,
    paddingTop: 92,
    backgroundColor: colors.bg,
  },
  presents: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  still: {
    // As wide as the screen and as tall as a film frame, 2.39 to 1.
    width: story.width,
    height: Math.round(story.width / 2.39),
    marginTop: 22,
  },
  title: {
    marginTop: 26,
    paddingHorizontal: 24,
    textAlign: 'center',
  },
  starring: {
    marginTop: 24,
    marginBottom: 8,
    textAlign: 'center',
  },
  centered: {
    textAlign: 'center',
    color: colors.ink,
  },
  credits: {
    position: 'absolute',
    left: 24,
    right: 24,
    bottom: 64,
    gap: 5,
  },
  released: {
    marginTop: 8,
    textAlign: 'center',
  },
});
