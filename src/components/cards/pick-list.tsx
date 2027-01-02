// The first step (mock 6.7): what to make a card from. A finished trip, a trip still ahead, your
// globe, or a place you want to go. The mock draws this as a sheet of finished trips only. It is a
// page here, because it now also lists the three kinds of card that need no finished trip.

import { GlobeHemisphereWest } from 'phosphor-react-native/src/icons/GlobeHemisphereWest';
import { Tag } from 'phosphor-react-native/src/icons/Tag';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SampleSwitch } from '@/components/profile/sample-switch';
import { Thumbnail } from '@/components/trips/photo';
import { cityOf, counted, monthName, nameOf, pastLine, photoOf } from '@/components/trips/words';
import { Row, RowList } from '@/components/ui/row';
import { EmptyState } from '@/components/ui/states';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { radius, screenMargin, size, space } from '@/constants/layout';
import type { CityOrPlace, Day, PastTrip } from '@/lib/shapes';

import type { CardsData } from './data';
import { sampleNames, type SampleName } from './sample';

export type Picked =
  | { kind: 'trip'; trip: PastTrip }
  | { kind: 'invite'; tripId: string; name: string }
  | { kind: 'globe' }
  | { kind: 'place'; what: CityOrPlace };

type Props = { data: CardsData; sample: SampleName | null; onPick: (picked: Picked) => void };

/** "15 February" */
const dayWords = (day: Day) => `${Number(day.slice(8, 10))} ${monthName(day)}`;

export function PickList({ data, sample, onPick }: Props) {
  const { top, bottom } = useSafeAreaInsets();
  const { trips, ahead, globe, wanted, account } = data;
  const hasGlobe = globe.lights.length > 0 || globe.rings.length > 0;
  const hasNothing = trips.length === 0 && ahead.length === 0 && wanted.length === 0 && !hasGlobe;

  if (hasNothing) {
    return (
      <View style={styles.screen}>
        <EmptyState
          title="Nothing to make a card from yet"
          message="Story cards are made from trips you’ve finished, trips you’re planning, your globe and places you want to go. Add one and it will be here."
        />
        {sample && (
          <View style={[styles.switch, { bottom: bottom + space.s24 }]}>
            <SampleSwitch names={sampleNames} current={sample} />
          </View>
        )}
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ paddingTop: top + size.navButton + space.s16, paddingBottom: bottom + space.s40 }}
      showsVerticalScrollIndicator={false}>
      <View style={styles.page}>
        <Text type="largeTitle" accessibilityRole="header">
          Make a story card
        </Text>

        {trips.length > 0 && (
          <Section title="Trips you’ve finished">
            {trips.map((trip) => (
              <Row
                key={trip.id}
                title={trip.name}
                subtitle={pastLine(trip.month, trip.days)}
                leading={<Thumbnail photo={trip.stops[0]?.city.photo ?? null} />}
                onPress={() => onPick({ kind: 'trip', trip })}
              />
            ))}
          </Section>
        )}

        {ahead.length > 0 && (
          <Section title="Trips ahead">
            {ahead.map(({ tripId, name, availableOn }) => (
              <Row
                key={tripId}
                title={name}
                subtitle={`Invite tag now. Its other cards from ${dayWords(availableOn)}`}
                leading={<Tile icon={<Tag size={size.icon} color={colors.ink2} />} />}
                onPress={() => onPick({ kind: 'invite', tripId, name })}
              />
            ))}
          </Section>
        )}

        {(hasGlobe || wanted.length > 0) && (
          <Section title="Any time">
            {hasGlobe && (
              <Row
                title="Your globe"
                subtitle={`${counted(globe.counts.cities, 'city', 'cities')}, ${counted(globe.counts.countries, 'country', 'countries')}`}
                leading={<Tile icon={<GlobeHemisphereWest size={size.icon} color={colors.ink2} />} />}
                onPress={() => onPick({ kind: 'globe' })}
              />
            )}
            {wanted.map((what) => (
              <Row
                key={what.kind === 'city' ? `city ${what.city.id}` : what.place.id}
                title={nameOf(what)}
                subtitle={what.kind === 'city' ? `Place card · ${what.city.country}` : `Place card · ${cityOf(what).name}`}
                leading={<Thumbnail photo={photoOf(what)} />}
                onPress={() => onPick({ kind: 'place', what })}
              />
            ))}
          </Section>
        )}

        <Text type="footnote" color="ink3" style={styles.note}>
          {trips.length === 0
            ? 'The boarding pass, receipt and the other trip cards are made from trips that have ended.'
            : 'Trip cards are made from trips that have ended.'}
          {ahead[0] ? ` ${ahead[0].name} will be here on ${dayWords(ahead[0].availableOn)}.` : ''}
          {account.isUnder18 ? ' Under 18, an invite tag and a place card go to Message or your trip chat only.' : ''}
        </Text>
      </View>
      {sample && <SampleSwitch names={sampleNames} current={sample} />}
    </ScrollView>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text type="footnote" color="ink3" accessibilityRole="header">
        {title}
      </Text>
      <RowList>{children}</RowList>
    </View>
  );
}

function Tile({ icon }: { icon: ReactNode }) {
  return <View style={styles.tile}>{icon}</View>;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  page: {
    paddingHorizontal: screenMargin,
  },
  section: {
    marginTop: space.s24,
  },
  tile: {
    width: size.thumbnail,
    height: size.thumbnail,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.thumbnail,
    backgroundColor: colors.s2,
  },
  note: {
    marginTop: space.s20,
  },
  switch: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
});
