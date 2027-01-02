// The receipt (mock 6.9): the trip as a till receipt on thermal paper, torn off at the bottom. No
// shop is named, nothing on it is money, and the barcode holds only the route.

import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { colors } from '@/constants/colors';
import type { CardNumber } from '@/lib/shapes';

import type { TripFacts } from './data';
import { Backdrop, Barcode, DashedRule, Mark, Mono } from './parts';
import { routeOf, routeText } from './route';
import { ink, receipt, story } from './sizes';
import { counted, scoreOf, shortDay, tripTitle, whenLine } from './words';

type Props = { facts: TripFacts; shown: CardNumber[]; showsStartingCity: boolean };

const inner = receipt.width - receipt.padding * 2;
/** Scored this or higher, they would go back. */
const GO_BACK_FROM = 7;

export function Receipt({ facts, shown, showsStartingCity }: Props) {
  const { trip, plan } = facts;
  const has = (number: CardNumber) => shown.includes(number);
  const when = whenLine(facts.dates, trip.month);
  const route = routeText(
    routeOf(
      trip.stops.map(({ city }) => city),
      facts.start,
      showsStartingCity,
    ),
  );

  const lines: [string, string][] = [];
  if (has('plan') && plan) {
    lines.push(
      ['CLIPS LIKED', counted(plan.clipsLiked)],
      ['MADE THE PLAN', counted(plan.madeThePlan)],
      ['ACTUALLY WENT', counted(plan.went)],
      ['GROUP VOTES', counted(plan.votes)],
      ['PASSED', counted(plan.passed)],
    );
  }
  if (has('photos') && facts.photoCount !== null) lines.push(['PHOTOS', counted(facts.photoCount)]);
  if (facts.bestDay !== null) lines.push(['BEST DAY', shortDay(facts.bestDay)]);
  if (has('score') && trip.score !== null) lines.push(['WOULD GO BACK', trip.score >= GO_BACK_FROM ? 'YES' : 'NOT YET']);

  return (
    <View style={styles.card}>
      <Backdrop picture={facts.cover} />
      <View style={styles.slip}>
        <View style={styles.paper}>
          <View style={styles.middle}>
            <Mark size={24} color={ink.print} />
            <Mono size={8} spaced={1} style={styles.title} lines={2}>
              {tripTitle(trip.name).toUpperCase()}
            </Mono>
            {when !== null && <Mono size={7}>{when}</Mono>}
          </View>

          <Rule />
          {trip.stops.map(({ city, days, score }, index) => (
            <Pair
              key={`${city.id} ${index}`}
              label={has('days') && days !== null ? `${days} ${days === 1 ? 'DAY' : 'DAYS'} ${city.name.toUpperCase()}` : city.name.toUpperCase()}
              value={has('score') && score !== null ? scoreOf(score) : ''}
            />
          ))}

          {lines.length > 0 && <Rule />}
          {lines.map(([label, value]) => (
            <Pair key={label} label={label} value={value} />
          ))}

          {has('days') && trip.days !== null && (
            <>
              <Rule />
              <Pair label="TOTAL" value={`${trip.days} ${trip.days === 1 ? 'DAY' : 'DAYS'} AWAY`} size={10} />
            </>
          )}

          <Rule />
          <View style={styles.middle}>
            <Mono size={7} spaced={1}>
              THANK YOU FOR GOING
            </Mono>
            <View style={styles.barcode}>
              <Barcode text={route} width={inner - 24} height={34} />
            </View>
            <Mono size={6} spaced={2}>
              {route}
            </Mono>
          </View>
        </View>
        <Torn />
      </View>
    </View>
  );
}

function Rule() {
  return (
    <View style={styles.rule}>
      <DashedRule width={inner} />
    </View>
  );
}

function Pair({ label, value, size = 7.5 }: { label: string; value: string; size?: number }) {
  return (
    <View style={styles.pair}>
      <Mono size={size} style={styles.label}>
        {label}
      </Mono>
      <Mono size={size}>{value}</Mono>
    </View>
  );
}

/** The edge where it was torn off the roll. */
function Torn() {
  const { width, tooth } = receipt;
  const teeth = Math.round(width / tooth);
  const step = width / teeth;
  let path = 'M0 0';
  for (let index = 0; index < teeth; index += 1) path += ` L${(index + 0.5) * step} ${tooth * 0.7} L${(index + 1) * step} 0`;
  return (
    <Svg width={width} height={tooth} style={styles.torn}>
      <Path d={`${path} Z`} fill={ink.thermal} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  card: {
    ...story,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
  },
  slip: {
    transform: [{ rotate: receipt.tilt }],
  },
  paper: {
    width: receipt.width,
    paddingHorizontal: receipt.padding,
    paddingTop: receipt.padding,
    paddingBottom: receipt.padding - 6,
    backgroundColor: ink.thermal,
    boxShadow: '0px 14px 32px rgba(0, 0, 0, 0.45)',
  },
  middle: {
    alignItems: 'center',
    gap: 3,
  },
  title: {
    marginTop: 6,
    textAlign: 'center',
  },
  rule: {
    marginVertical: 9,
  },
  pair: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    marginVertical: 1.5,
  },
  label: {
    flexShrink: 1,
  },
  barcode: {
    marginTop: 8,
    marginBottom: 2,
  },
  torn: {
    // Closes the hairline a rotated edge can leave between the two.
    marginTop: -0.5,
  },
});
