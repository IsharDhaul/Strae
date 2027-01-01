import { router, useIsFocused, useLocalSearchParams, type Href } from 'expo-router';
import { CalendarBlank } from 'phosphor-react-native/src/icons/CalendarBlank';
import { Plus } from 'phosphor-react-native/src/icons/Plus';
import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Calendar } from '@/components/trips/calendar';
import { IconButton } from '@/components/trips/icon-button';
import { NewTripSheet, startKinds, tripAfterBuild, type Start } from '@/components/trips/new-trip-sheet';
import { PhotoFill, Shade } from '@/components/trips/photo';
import { nextTrip, rowPadding, titleCollapse, titleTop, tripThumbnail, wantCard } from '@/components/trips/sizes';
import { NextTrip, TripLine, TripRow } from '@/components/trips/trip-rows';
import { usePastTripPhotos } from '@/components/trips/use-past-trip-photos';
import { useLoad, whatHappened } from '@/components/trips/use-load';
import { nameOf, pastLine, photoOf } from '@/components/trips/words';
import { NavButton } from '@/components/ui/nav-button';
import { PressScale } from '@/components/ui/press-scale';
import { RowList } from '@/components/ui/row';
import { EmptyState, FailedState, LoadingShape, LoadingState, OfflineNotice } from '@/components/ui/states';
import { Text } from '@/components/ui/text';
import { TopBar } from '@/components/ui/top-bar';
import { colors } from '@/constants/colors';
import { dock, radius, screenMargin, size, space } from '@/constants/layout';
import { useEntry } from '@/hooks/use-entry';
import { getGlobe, getPastTrips } from '@/lib/data/globe';
import { getTrip, getTrips, getWantToGo } from '@/lib/data/trips';
import type { GlobeCounts, PastTrip, TripSummary, WantToGo } from '@/lib/shapes';

async function loadTrips() {
  // The globe first: it turns a trip that has just ended into a past trip.
  const { counts } = await getGlobe();
  const [trips, past, wants] = await Promise.all([getTrips(), getPastTrips(), getWantToGo()]);
  return { trips, past, wants, counts, fromClips: await onlyFromClips(trips) };
}

/** The trips whose every waiting place came from a clip, so the row can say so. Only rows with that line are asked about. */
async function onlyFromClips(trips: TripSummary[]): Promise<Set<string>> {
  const asked = trips.filter((trip) => trip.members.length < 2 && trip.ideaCount > 0);
  // One that can't be read keeps the plainer words, rather than taking the whole list down with it.
  const answers = await Promise.allSettled(asked.map((trip) => getTrip(trip.id)));
  const full = answers.flatMap((answer) => (answer.status === 'fulfilled' ? [answer.value] : []));
  return new Set(
    full
      .filter(({ ideas }) => ideas.length > 0 && ideas.every(({ clipId }) => clipId !== null))
      .map(({ id }) => id),
  );
}

/** Trips (mock 4.1 and 4.2, empty 9.2). `/trips?start=clip&id=…` opens New trip on top, from any screen. */
export default function TripsScreen() {
  const { top } = useSafeAreaInsets();
  const isFocused = useIsFocused();
  const { data, error, reload } = useLoad(loadTrips);
  const [isScrolled, setIsScrolled] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);

  const params = useLocalSearchParams<{ start?: string; id?: string }>();
  const from = startKinds.find((kind) => kind === params.start);
  const start: Start | null = from ? { from, id: params.id ?? '' } : null;
  const openNewTrip = (next: Start) => router.setParams({ start: next.from, id: next.id });
  const closeNewTrip = () => router.setParams({ start: undefined, id: undefined });

  const openTrip = (tripId: string) => router.push({ pathname: '/trips/[trip]', params: { trip: tripId } });
  const isEmpty = data !== null && data.trips.length + data.past.length + data.wants.length === 0;

  let content: ReactNode;
  if (data === null) {
    content = error ? (
      <View style={styles.failed}>
        <FailedState
          title="Your trips didn’t load"
          message={whatHappened(error, 'Your trips are safe.')}
          onRetry={() => void reload()}
        />
      </View>
    ) : (
      <LoadingTrips />
    );
  } else {
    content = (
      <>
        {error && <OfflineNotice message={whatHappened(error, 'These are your trips as they were.')} />}
        <TripsAhead
          trips={data.trips}
          fromClips={data.fromClips}
          onOpen={(trip) => (trip.startsOn === null ? openNewTrip({ from: 'draft', id: trip.id }) : openTrip(trip.id))}
        />
        <View style={styles.newTrip}>
          <IconButton
            kind="secondary"
            label="New trip"
            icon={<Plus size={size.iconSmall} color={colors.ink} weight="bold" />}
            onPress={() => openNewTrip({ from: 'nothing', id: '' })}
          />
        </View>
        {data.past.length > 0 && <WhereYouHaveBeen past={data.past} counts={data.counts} />}
        {data.wants.length > 0 && <WantStrip wants={data.wants} />}
      </>
    );
  }

  return (
    <View style={styles.screen}>
      {isEmpty ? (
        <View style={[styles.screen, { paddingTop: top + size.navButton }]}>
          <Text type="largeTitle" accessibilityRole="header" style={styles.emptyTitle}>
            Trips
          </Text>
          <EmptyState
        belowTitle
            title="No trips yet"
            message="A trip starts from a clip you like, a place you search, or a friend’s invite."
            action={{ label: 'New trip', onPress: () => openNewTrip({ from: 'nothing', id: '' }) }}
            secondAction={{ label: 'Watch clips', onPress: () => router.navigate('/reels') }}
          />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.content, { paddingTop: top + size.navButton }]}
          onScroll={(event) => setIsScrolled(event.nativeEvent.contentOffset.y > titleCollapse)}
          scrollEventThrottle={16}>
          <View style={styles.titleRow}>
            <Text type="largeTitle" accessibilityRole="header">
              Trips
            </Text>
            {data !== null && (
              <PressScale accessibilityLabel="Calendar" onPress={() => setCalendarOpen(true)} style={styles.calendar}>
                <CalendarBlank size={size.iconSmall} color={colors.ink} />
              </PressScale>
            )}
          </View>
          {content}
        </ScrollView>
      )}

      <View style={styles.bar}>
        {isScrolled && (
          <>
            <Shade from="top" color="bg" opacity={1} />
            <View style={[styles.smallTitle, { top }]}>
              <Text type="headline">Trips</Text>
            </View>
          </>
        )}
        <TopBar
          left={<NavButton text="Been" onPress={() => router.push('/been')} />}
          right={<NavButton text="Want to go" onPress={() => router.push('/trips/want-to-go')} />}
        />
      </View>

      <Calendar
        // Out of the way while a trip opened from it is on screen, and back on the way back.
        visible={calendarOpen && isFocused}
        trips={data?.trips ?? []}
        onClose={() => setCalendarOpen(false)}
        onOpenTrip={openTrip}
      />
      <NewTripSheet
        start={isFocused ? start : null}
        onClose={closeNewTrip}
        onSaved={(tripId, opensTrip) => {
          closeNewTrip();
          void reload();
          if (opensTrip) router.push(tripAfterBuild(tripId));
        }}
      />
    </View>
  );
}

type TripsAheadProps = { trips: TripSummary[]; fromClips: Set<string>; onOpen: (trip: TripSummary) => void };

function TripsAhead({ trips, fromClips, onOpen }: TripsAheadProps) {
  // They come soonest first, with the ones that have no dates at the end.
  const [first] = trips;
  const next = first && first.startsOn !== null && first.endsOn !== null ? first : null;
  return (
    <>
      {next?.startsOn && next.endsOn && (
        <NextTrip trip={next} startsOn={next.startsOn} endsOn={next.endsOn} onPress={() => onOpen(next)} />
      )}
      <RowList style={styles.rows}>
        {trips
          .filter((trip) => trip !== next)
          .map((trip) => (
            <TripRow key={trip.id} trip={trip} isFromClips={fromClips.has(trip.id)} onPress={() => onOpen(trip)} />
          ))}
      </RowList>
    </>
  );
}

function SectionHeader({ title, link, href }: { title: string; link: string; href: Href }) {
  return (
    <View style={styles.sectionHeader}>
      <Text type="title2" accessibilityRole="header">
        {title}
      </Text>
      <PressScale accessibilityLabel={`${title}, ${link}`} hitSlop={space.s12} onPress={() => router.push(href)}>
        <Text type="subhead" color="ink2">
          {link}
        </Text>
      </PressScale>
    </View>
  );
}

function WhereYouHaveBeen({ past, counts }: { past: PastTrip[]; counts: GlobeCounts }) {
  const { account } = useEntry();
  const { photoOf: photoOfTrip, change } = usePastTripPhotos(past, account?.id ?? null);
  const numbers = [
    { label: past.length === 1 ? 'trip' : 'trips', value: past.length },
    { label: counts.cities === 1 ? 'city' : 'cities', value: counts.cities },
    { label: counts.countries === 1 ? 'country' : 'countries', value: counts.countries },
    { label: counts.daysAway === 1 ? 'day away' : 'days away', value: counts.daysAway },
  ];
  return (
    <View style={styles.section}>
      <SectionHeader title="Where you’ve been" link="Rankings" href="/been" />
      <View style={styles.numbers}>
        {numbers.map(({ label, value }) => (
          <View key={label} accessible accessibilityLabel={`${value ?? 'Unknown'} ${label}`}>
            <Text type="number">{value ?? '–'}</Text>
            <Text type="caption" color="ink3" style={styles.numberLabel}>
              {label}
            </Text>
          </View>
        ))}
      </View>
      <RowList>
        {past.map((trip) => (
          // A past trip's page (2.5) lives under Home, where its globe is.
          <TripLine
            key={trip.id}
            photo={photoOfTrip(trip)}
            title={trip.name}
            subtitle={pastLine(trip.month, trip.days)}
            hasChevron
            onPressPhoto={() => change(trip)}
            onPress={() => router.push({ pathname: '/home/[pastTrip]', params: { pastTrip: trip.id } })}
          />
        ))}
      </RowList>
    </View>
  );
}

function WantStrip({ wants }: { wants: WantToGo[] }) {
  return (
    <View style={styles.section}>
      <SectionHeader title="Want to go" link={`All ${wants.length}`} href="/trips/want-to-go" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.strip} contentContainerStyle={styles.stripContent}>
        {wants.map(({ id, what }) => (
          <PressScale
            key={id}
            accessibilityLabel={nameOf(what)}
            onPress={() => router.push({ pathname: '/place/[place]', params: { place: placeId(what), kind: what.kind } })}
            style={styles.want}>
            <PhotoFill photo={photoOf(what)} />
            <Shade from="bottom" color="bg3" />
            <Text type="title3" color="white" numberOfLines={2}>
              {nameOf(what)}
            </Text>
          </PressScale>
        ))}
      </ScrollView>
    </View>
  );
}

const placeId = (what: WantToGo['what']) => (what.kind === 'city' ? String(what.city.id) : what.place.id);

function LoadingTrips() {
  return (
    <LoadingState>
      <LoadingShape width="100%" height={nextTrip.height} radius={nextTrip.radius} />
      {[0, 1].map((row) => (
        <View key={row} style={styles.loadingRow}>
          <LoadingShape width={tripThumbnail.size} height={tripThumbnail.size} radius={tripThumbnail.radius} />
          <View style={styles.loadingWords}>
            <LoadingShape width="60%" height={space.s20} />
            <LoadingShape width="40%" height={space.s16} />
          </View>
        </View>
      ))}
    </LoadingState>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    paddingHorizontal: screenMargin,
    // The last row can scroll clear of the dock.
    paddingBottom: dock.bottom + dock.height + space.s24,
  },
  emptyTitle: {
    marginTop: titleTop,
    paddingHorizontal: screenMargin,
  },
  failed: {
    marginTop: space.s40,
  },
  bar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    pointerEvents: 'box-none',
  },
  smallTitle: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: size.navButton,
    alignItems: 'center',
    justifyContent: 'center',
    pointerEvents: 'none',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: size.navButton,
    marginTop: titleTop,
    marginBottom: space.s16,
  },
  calendar: {
    width: size.navButton,
    height: size.navButton,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.capsule,
    borderWidth: size.hairline,
    borderColor: colors.glassEdge,
    backgroundColor: colors.s1,
  },
  rows: {
    marginTop: space.s8 - 2,
  },
  newTrip: {
    marginTop: rowPadding,
  },
  section: {
    marginTop: space.s24 + space.s4,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  numbers: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginTop: space.s8 - 2,
    marginBottom: space.s12,
  },
  numberLabel: {
    marginTop: space.s4,
  },
  strip: {
    marginTop: wantCard.gap,
    marginHorizontal: -screenMargin,
  },
  stripContent: {
    gap: wantCard.gap,
    paddingHorizontal: screenMargin,
  },
  want: {
    width: wantCard.width,
    height: wantCard.height,
    justifyContent: 'flex-end',
    overflow: 'hidden',
    padding: space.s12,
    borderRadius: radius.card,
    backgroundColor: colors.s2,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: rowPadding,
    marginTop: space.s20,
  },
  loadingWords: {
    flex: 1,
    gap: space.s8,
  },
});
