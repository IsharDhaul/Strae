// One day of the plan: its stops in order, how you get from each to the next, and what the day costs.

import { AirplaneTilt } from 'phosphor-react-native/src/icons/AirplaneTilt';
import { Boat } from 'phosphor-react-native/src/icons/Boat';
import { Bus } from 'phosphor-react-native/src/icons/Bus';
import { Car } from 'phosphor-react-native/src/icons/Car';
import { Moon } from 'phosphor-react-native/src/icons/Moon';
import { PersonSimpleWalk } from 'phosphor-react-native/src/icons/PersonSimpleWalk';
import { Plus } from 'phosphor-react-native/src/icons/Plus';
import { Subway } from 'phosphor-react-native/src/icons/Subway';
import { Train } from 'phosphor-react-native/src/icons/Train';
import { Fragment } from 'react';
import { StyleSheet, View } from 'react-native';

import { stopRow } from '@/components/trip/sizes';
import { clock, distanceText, moneyText, shortDay, weekdayName } from '@/components/trip/words';
import { IconButton } from '@/components/trips/icon-button';
import { Thumbnail } from '@/components/trips/photo';
import { counted } from '@/components/trips/words';
import { PressScale } from '@/components/ui/press-scale';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { radius, screenMargin, size, space } from '@/constants/layout';
import type { PlanDay, Stop, TransportMode } from '@/lib/shapes';

const modes: Record<TransportMode, { Icon: typeof Bus; word: string }> = {
  walk: { Icon: PersonSimpleWalk, word: 'walk' },
  transit: { Icon: Subway, word: 'by transit' },
  train: { Icon: Train, word: 'by train' },
  bus: { Icon: Bus, word: 'by bus' },
  car: { Icon: Car, word: 'by car' },
  boat: { Icon: Boat, word: 'by boat' },
  plane: { Icon: AirplaneTilt, word: 'by plane' },
};

type DayPlanProps = { day: PlanDay; onStop: (stop: Stop) => void; onAddPlace: () => void };

export function DayPlan({ day, onStop, onAddPlace }: DayPlanProps) {
  return (
    <View style={styles.list}>
      {day.stops.length === 0 && (
        <Text color="ink2" style={styles.empty}>
          Nothing is planned for {weekdayName(day.day)} yet.
        </Text>
      )}
      {day.stops.map((stop, index) => (
        <Fragment key={stop.id}>
          {index > 0 && <Way travel={stop.place && day.stops[index - 1].place ? stop.travel : null} />}
          {stop.place ? (
            <StopRow stop={stop} number={index + 1} onPress={() => onStop(stop)} />
          ) : (
            <HiddenStopRow stop={stop} number={index + 1} />
          )}
        </Fragment>
      ))}
      <View style={styles.foot}>
        <IconButton
          kind="secondary"
          label="Add a place"
          icon={<Plus size={18} color={colors.ink} weight="bold" />}
          onPress={onAddPlace}
        />
        {day.cost && (
          // PRD rule 3: a price always says when it was checked.
          <Text type="footnote" color="ink3" style={styles.cost}>
            {`About ${moneyText(day.cost)} each for ${weekdayName(day.day)}, before the journey and the room. Prices checked ${shortDay(day.cost.checkedOn)}.`}
          </Text>
        )}
      </View>
    </View>
  );
}

function StopRow({ stop, number, onPress }: { stop: Stop; number: number; onPress: () => void }) {
  const { place, startsAt, cost, hoursNotConfirmed } = stop;
  if (!place) return null;
  const price = cost && cost.amount > 0 ? `About ${moneyText(cost)}.` : null;
  const about = [place.description?.replace(/\.?$/, '.'), price].filter(Boolean).join(' ');
  return (
    <PressScale
      accessibilityLabel={[`Stop ${number}`, clock(startsAt), place.name, about, hoursNotConfirmed && 'Hours not confirmed']
        .filter(Boolean)
        .join(', ')}
      onPress={onPress}
      style={styles.stop}>
      <Text type="footnote" color="ink2" style={styles.time}>
        {clock(startsAt)}
      </Text>
      <Number number={number} />
      <View style={styles.words}>
        <Text type="headline">{place.name}</Text>
        {about !== '' && (
          <Text type="subhead" color="ink2">
            {about}
          </Text>
        )}
        {hoursNotConfirmed && (
          <Text type="footnote" color="ink3">
            Hours not confirmed
          </Text>
        )}
      </View>
      <Thumbnail photo={place.photo} size={stopRow.thumbnail} radius={stopRow.thumbnailRadius} />
    </PressScale>
  );
}

/** What someone under 18 sees of a nightlife stop: its time and number, and nothing else (11.10). */
function HiddenStopRow({ stop, number }: { stop: Stop; number: number }) {
  return (
    <View accessible accessibilityLabel={`Stop ${number}, ${clock(stop.startsAt)}, This place is 18+. The others can see it.`} style={styles.stop}>
      <Text type="footnote" color="ink2" style={styles.time}>
        {clock(stop.startsAt)}
      </Text>
      <Number number={number} isHidden />
      <View style={styles.words}>
        <Text type="headline" color="ink2">
          This place is 18+
        </Text>
        <Text type="subhead" color="ink3">
          The others can see it.
        </Text>
      </View>
      <View style={styles.moon}>
        <Moon size={size.iconSmall} color={colors.ink2} />
      </View>
    </View>
  );
}

function Number({ number, isHidden = false }: { number: number; isHidden?: boolean }) {
  return (
    <View style={[styles.number, isHidden && styles.hiddenNumber]}>
      <Text type="footnoteStrong" color={isHidden ? 'ink2' : 'bg'} allowFontScaling={false}>
        {number}
      </Text>
    </View>
  );
}

/** The dots always show. The words don't when the way isn't known. */
function Way({ travel }: { travel: Stop['travel'] }) {
  const { Icon, word } = modes[travel?.mode ?? 'walk'];
  const distance = travel?.distanceMeters == null ? null : distanceText(travel.distanceMeters);
  return (
    <View
      accessible={travel !== null}
      accessibilityLabel={travel ? [`${counted(travel.minutes, 'minute')} ${word}`, distance].filter(Boolean).join(', ') : undefined}
      style={styles.way}>
      <View style={styles.dots}>
        {Array.from({ length: stopRow.dots }, (_, index) => (
          <View key={index} style={styles.dot} />
        ))}
      </View>
      {travel && (
        <>
          <Icon size={14} color={colors.ink3} />
          <Text type="caption" color="ink3">
            {travel.minutes} min
          </Text>
          {distance !== null && (
            <>
              <View style={styles.rule} />
              <Text type="caption" color="ink3">
                {distance}
              </Text>
            </>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    paddingHorizontal: screenMargin,
  },
  empty: {
    paddingVertical: space.s16,
  },
  stop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: stopRow.gap,
    paddingTop: stopRow.gap,
  },
  time: {
    minWidth: stopRow.time,
    lineHeight: stopRow.number,
    fontVariant: ['tabular-nums'],
  },
  number: {
    width: stopRow.number,
    height: stopRow.number,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.capsule,
    backgroundColor: colors.ink,
  },
  hiddenNumber: {
    backgroundColor: colors.s3,
  },
  words: {
    flex: 1,
    paddingBottom: space.s12,
  },
  moon: {
    width: stopRow.thumbnail,
    height: stopRow.thumbnail,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: stopRow.thumbnailRadius,
    backgroundColor: colors.s3,
  },
  way: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s4,
    minHeight: stopRow.walk,
    paddingLeft: stopRow.time + stopRow.gap,
  },
  dots: {
    alignItems: 'center',
    justifyContent: 'space-between',
    width: stopRow.number,
    height: stopRow.walk,
    marginRight: stopRow.gap - space.s4,
  },
  rule: {
    width: 1,
    height: '60%',
    marginHorizontal: space.s4,
    backgroundColor: colors.grabber,
  },
  dot: {
    width: stopRow.dot,
    height: stopRow.dot,
    borderRadius: stopRow.dot,
    backgroundColor: colors.grabber,
  },
  foot: {
    gap: space.s12,
    marginTop: space.s12,
  },
  cost: {
    textAlign: 'center',
  },
});
