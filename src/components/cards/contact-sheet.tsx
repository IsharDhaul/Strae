// The contact sheet: six of the person's own photos as three strips of film, with their favourite
// circled in red grease pencil. Not in the mock: built from its written description. The photos
// never leave the phone except inside the finished picture, when the person sends it.

import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { colors } from '@/constants/colors';
import type { CardNumber } from '@/lib/shapes';

import type { Picture, TripFacts } from './data';
import { PHOTOS_ON_SHEET } from './designs';
import { Mark, Mono, Photo, Serif } from './parts';
import { ink, story } from './sizes';
import { counted, monthYear, tripTitle } from './words';

const frame = { width: 148, height: 99, gap: 14 };
const hole = { width: 9, height: 6, gap: 9 };
const strip = { padding: 6, height: frame.height + 2 * (hole.height + 12) };
const tilts = ['-1.6deg', '1.1deg', '-0.7deg'];
const holes = Array.from({ length: Math.ceil((story.width + 40) / (hole.width + hole.gap)) }, (_, index) => index);

export function ContactSheet({ facts, shown }: { facts: TripFacts; shown: CardNumber[] }) {
  const { trip } = facts;
  const photos = facts.photos.slice(0, PHOTOS_ON_SHEET);
  const line = [
    'CONTACT SHEET',
    trip.month && monthYear(trip.month),
    shown.includes('photos') && facts.photoCount !== null && `${counted(facts.photoCount)} PHOTOS`,
  ].filter(Boolean);

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Mark size={20} />
        <Serif size={32} lines={2} style={styles.title}>
          {tripTitle(trip.name)}
        </Serif>
        <Mono size={7} color={colors.ink2} spaced={1.2}>
          {line.join('  ·  ')}
        </Mono>
      </View>

      <View style={styles.strips}>
        {[0, 1, 2].map((row) => (
          <View key={row} style={[styles.strip, { transform: [{ rotate: tilts[row] }] }]}>
            <Holes />
            <View style={styles.frames}>
              {[0, 1].map((column) => {
                const index = row * 2 + column;
                return <Frame key={column} picture={photos[index] ?? null} number={index + 1} circled={facts.favourite === index} />;
              })}
            </View>
            <Holes />
          </View>
        ))}
      </View>
    </View>
  );
}

function Holes() {
  return (
    <View style={styles.holes}>
      {holes.map((index) => (
        <View key={index} style={styles.hole} />
      ))}
    </View>
  );
}

function Frame({ picture, number, circled }: { picture: Picture | null; number: number; circled: boolean }) {
  return (
    <View>
      <Photo picture={picture} style={styles.frame} />
      <Mono size={6} color={colors.ink3} spaced={1} style={styles.number}>
        {`${number}A`}
      </Mono>
      {circled && <Circle />}
    </View>
  );
}

/** Drawn by hand: it goes round once, overshoots and doesn't quite close. */
function Circle() {
  const width = frame.width + 26;
  const height = frame.height + 30;
  return (
    <Svg width={width} height={height} viewBox="0 0 174 129" style={styles.circle}>
      <Path
        d="M 96 6 C 44 2, 6 26, 5 64 C 4 104, 50 125, 92 123 C 138 121, 170 98, 169 62 C 168 26, 132 5, 78 9 C 66 10, 56 13, 48 17"
        fill="none"
        stroke={ink.pencil}
        strokeWidth={3}
        strokeLinecap="round"
      />
    </Svg>
  );
}

const styles = StyleSheet.create({
  card: {
    ...story,
    paddingTop: 84,
    backgroundColor: colors.bg,
    overflow: 'hidden',
  },
  header: {
    gap: 6,
    paddingHorizontal: 20,
  },
  title: {
    marginTop: 8,
  },
  strips: {
    gap: 16,
    marginTop: 24,
  },
  strip: {
    // Wider than the card, so a tilted strip still runs off both edges.
    width: story.width + 40,
    height: strip.height,
    marginLeft: -20,
    paddingVertical: strip.padding,
    justifyContent: 'space-between',
    backgroundColor: ink.film,
  },
  holes: {
    flexDirection: 'row',
    gap: hole.gap,
    overflow: 'hidden',
  },
  hole: {
    width: hole.width,
    height: hole.height,
    borderRadius: 1.5,
    backgroundColor: colors.bg,
  },
  frames: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: frame.gap,
    // Above the holes, so the pencil circle is drawn over the edge of the film.
    zIndex: 1,
  },
  frame: {
    width: frame.width,
    height: frame.height,
    borderRadius: 2,
  },
  number: {
    position: 'absolute',
    left: 0,
    bottom: -9,
  },
  circle: {
    position: 'absolute',
    top: -15,
    left: -13,
    transform: [{ rotate: '-3deg' }],
  },
});
