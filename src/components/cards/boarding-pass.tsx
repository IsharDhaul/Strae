// The boarding pass (mock 6.8): a bone paper pass, slightly crooked, over a blurred photo from the
// trip. No airline is named or drawn, and the barcode holds only the route.

import { AirplaneTilt } from 'phosphor-react-native/src/icons/AirplaneTilt';
import { StyleSheet, View } from 'react-native';

import { colors } from '@/constants/colors';
import type { CardNumber } from '@/lib/shapes';

import type { TripFacts } from './data';
import { Backdrop, Barcode, DashedRule, Mark, Mono } from './parts';
import { cityCode, routeOf, routeText } from './route';
import { ink, pass, story } from './sizes';
import { counted, firstName, passDay, scoreOf, two, whenLine } from './words';

type Props = { facts: TripFacts; shown: CardNumber[]; showsStartingCity: boolean; name: string };

const inner = pass.width - pass.padding * 2;

export function BoardingPass({ facts, shown, showsStartingCity, name }: Props) {
  const { trip } = facts;
  const route = routeOf(
    trip.stops.map(({ city }) => city),
    facts.start,
    showsStartingCity,
  );
  const when = whenLine(facts.dates, trip.month, passDay);
  const has = (number: CardNumber) => shown.includes(number);

  const cells: [string, string][] = [];
  if (has('days') && trip.days !== null) cells.push(['DAYS AWAY', two(trip.days)]);
  if (has('cities')) cells.push(['CITIES', two(trip.stops.length)]);
  if (has('miles') && route.miles !== null) cells.push(['MILES', counted(route.miles)]);
  if (has('score') && trip.score !== null) cells.push(['YOUR SCORE', scoreOf(trip.score)]);
  const friends = has('friends') ? facts.friends : null;

  return (
    <View style={styles.card}>
      <Backdrop picture={facts.cover} />
      <View style={styles.pass}>
        <View style={styles.header}>
          <Mark size={19} color={ink.print} />
          <Mono size={7} spaced={1.4}>
            BOARDING PASS
          </Mono>
        </View>
        <View style={styles.rule} />

        <Field label="PASSENGER" value={firstName(name).toUpperCase()} />

        <View style={styles.ends}>
          {route.from && <End label="FROM" city={route.from.name} />}
          {route.from && (
            <View style={styles.plane}>
              <AirplaneTilt size={18} weight="fill" color={ink.print} />
            </View>
          )}
          <End label="TO" city={route.to.name} />
        </View>

        {when !== null && <Field label="DATE" value={when} />}
        <View style={styles.hairline} />
        {route.via.length > 0 && (
          <Field label="VIA" value={route.via.map((city) => city.name.toUpperCase()).join(' / ')} lines={2} />
        )}

        {cells.length > 0 && (
          <View style={styles.cells}>
            {cells.map(([label, value]) => (
              <View key={label} style={styles.cell}>
                <Mono size={6} color={ink.faint} spaced={0.8}>
                  {label}
                </Mono>
                <Mono size={13}>{value}</Mono>
              </View>
            ))}
          </View>
        )}
        {friends !== null && friends > 0 && (
          <Mono size={8} spaced={0.6} style={styles.with}>
            {`TRAVELLING WITH ${friends} ${friends === 1 ? 'FRIEND' : 'FRIENDS'}`}
          </Mono>
        )}

        {/* The tear: a dashed line between two bites out of the paper's edge. */}
        <View style={styles.tear}>
          <View style={styles.notch} />
          <DashedRule width={pass.width - pass.notch} color={ink.faint} />
          <View style={styles.notch} />
        </View>

        <Barcode text={routeText(route)} width={inner} height={54} />
        <Mono size={6} color={ink.faint} spaced={2} style={styles.code}>
          {routeText(route)}
        </Mono>
      </View>
    </View>
  );
}

function Field({ label, value, lines = 1 }: { label: string; value: string; lines?: number }) {
  return (
    <View style={styles.field}>
      <Mono size={6} color={ink.faint} spaced={0.8}>
        {label}
      </Mono>
      <Mono size={11} lines={lines}>
        {value}
      </Mono>
    </View>
  );
}

function End({ label, city }: { label: string; city: string }) {
  return (
    <View style={styles.end}>
      <Mono size={6} color={ink.faint} spaced={0.8}>
        {label}
      </Mono>
      <Mono size={40} style={styles.big}>
        {cityCode(city)}
      </Mono>
      <Mono size={7} spaced={0.6}>
        {city.toUpperCase()}
      </Mono>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    ...story,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
  },
  pass: {
    width: pass.width,
    padding: pass.padding,
    paddingBottom: pass.padding - 4,
    borderRadius: pass.radius,
    overflow: 'hidden',
    backgroundColor: ink.paper,
    transform: [{ rotate: pass.tilt }],
    boxShadow: '0px 18px 40px rgba(0, 0, 0, 0.5)',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rule: {
    height: 1.5,
    marginTop: 8,
    backgroundColor: ink.rule,
  },
  hairline: {
    height: 0.5,
    marginTop: 14,
    backgroundColor: ink.faint,
  },
  field: {
    gap: 3,
    marginTop: 14,
  },
  ends: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    marginTop: 14,
  },
  end: {
    flex: 1,
    gap: 2,
  },
  big: {
    lineHeight: 46,
    letterSpacing: -1,
  },
  plane: {
    width: 26,
    height: 46,
    marginBottom: 10,
    justifyContent: 'center',
  },
  cells: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  cell: {
    flex: 1,
    gap: 3,
  },
  with: {
    marginTop: 12,
  },
  tear: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
    marginBottom: 12,
    marginHorizontal: -(pass.padding + pass.notch / 2),
  },
  notch: {
    width: pass.notch,
    height: pass.notch,
    borderRadius: pass.notch / 2,
    backgroundColor: colors.bg,
  },
  code: {
    marginTop: 6,
    textAlign: 'center',
  },
});
