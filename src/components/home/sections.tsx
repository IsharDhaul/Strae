// Everything under the globe: the four counts, the next trip or the invite, standing among friends,
// best cities, days away by year and what friends did (mock 2.1, 2.2 and 2.9).

import { router } from 'expo-router';
import { Fragment, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { Avatar } from '@/components/clip/avatar';
import type { HomeData } from '@/components/home/data';
import { bars, cityPicture, inviteCard, nextPicture, rankWidth } from '@/components/home/sizes';
import { inviteTitle, nextTripLine, nextTripTitle } from '@/components/home/words';
import { pageOf } from '@/components/place/subject';
import { Thumbnail } from '@/components/trips/photo';
import { joined } from '@/components/trips/words';
import { Button } from '@/components/ui/button';
import { PressScale } from '@/components/ui/press-scale';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { screenMargin, size, space } from '@/constants/layout';
import { today } from '@/lib/dates';
import type { City, HomeScroll } from '@/lib/shapes';

const openBeen = () => router.push('/been');

export function Counts({ data, isEmpty, onPressMiles }: { data: HomeData; isEmpty: boolean; onPressMiles: () => void }) {
  const { fontScale } = useWindowDimensions();
  const { counts } = data.globe;
  const numbers = [
    { label: counts.cities === 1 ? 'city' : 'cities', value: counts.cities, onPress: openBeen },
    { label: counts.countries === 1 ? 'country' : 'countries', value: counts.countries, onPress: openBeen },
    { label: counts.daysAway === 1 ? 'day away' : 'days away', value: counts.daysAway },
    {
      label: data.account.joinedOn === today() ? (isEmpty ? 'from today' : 'counting from today') : 'since you joined',
      value: data.miles,
      unit: 'mi',
      onPress: onPressMiles,
    },
  ];
  // Large text takes two rows of two.
  const wraps = fontScale > 1.35;
  return (
    <View style={[styles.counts, wraps && styles.countsWrapped]}>
      {numbers.map(({ label, value, unit, onPress }) => {
        const shown = value === null ? '–' : value.toLocaleString('en-US');
        const spoken = `${value === null ? 'Unknown' : shown} ${unit ? 'miles ' : ''}${label}`;
        const content = (
          <>
            <Text type="number" color={isEmpty ? 'ink3' : 'ink'}>
              {shown}
              {unit && (
                <Text type="subhead" color="ink2">
                  {unit}
                </Text>
              )}
            </Text>
            <Text type="caption" color="ink3">
              {label}
            </Text>
          </>
        );
        // Plain where there is nothing to open, so it never looks switched off.
        return onPress && !isEmpty ? (
          <PressScale key={label} accessibilityLabel={spoken} onPress={onPress} style={wraps && styles.countHalf}>
            {content}
          </PressScale>
        ) : (
          <View key={label} accessible accessibilityLabel={spoken} style={wraps && styles.countHalf}>
            {content}
          </View>
        );
      })}
    </View>
  );
}

export function NextTrip({ trip }: { trip: NonNullable<HomeData['next']> }) {
  const open = () => router.push({ pathname: '/trips/[trip]', params: { trip: trip.id } });
  const title = nextTripTitle(trip);
  const line = nextTripLine(trip);
  return (
    <View style={styles.next}>
      <PressScale accessibilityLabel={`Next trip. ${title}. ${line}`} onPress={open} style={styles.nextBody}>
        <Thumbnail photo={trip.destination.photo} size={nextPicture.size} radius={nextPicture.radius} />
        <View style={styles.grow}>
          <Text type="footnote" color="ink3">
            Next
          </Text>
          <Text type="headline">{title}</Text>
          <Text type="subhead" color="ink2">
            {line}
          </Text>
        </View>
      </PressScale>
      {trip.openVotes > 0 && (
        <Button
          label="Vote"
          size="medium"
          onPress={() => router.push({ pathname: '/trips/[trip]/chat', params: { trip: trip.id } })}
        />
      )}
    </View>
  );
}

type InviteProps = {
  invite: NonNullable<HomeData['invite']>;
  joining: boolean;
  onJoin: () => void;
  onNotNow: () => void;
};

export function InviteCard({ invite: { preview }, joining, onJoin, onNotNow }: InviteProps) {
  const who = preview.invitedBy;
  return (
    <View style={styles.invite}>
      <View style={styles.inviteWho}>
        {who && <Avatar person={who} size={space.s24} />}
        <Text type="subhead" color="ink2" style={styles.grow}>
          {joined(
            who ? `${who.name.split(' ')[0]} invited you` : 'You’re invited',
            `${preview.memberCount} going`,
          )}
        </Text>
      </View>
      <Text type="title2" style={styles.inviteTitle}>
        {inviteTitle(preview)}
      </Text>
      <View style={styles.inviteButtons}>
        <Button label="Join the trip" size="medium" working={joining} onPress={onJoin} style={styles.grow} />
        <Button label="Not now" kind="secondary" size="medium" onPress={onNotNow} />
      </View>
    </View>
  );
}

function Section({ title, link, onPressLink, children }: {
  title: string;
  link?: string;
  onPressLink?: () => void;
  children: ReactNode;
}) {
  return (
    <View>
      <View style={styles.sectionHeader}>
        <Text type="title2" accessibilityRole="header" style={styles.grow}>
          {title}
        </Text>
        {link !== undefined && (
          <PressScale accessibilityLabel={`${title}, ${link}`} hitSlop={space.s12} onPress={onPressLink}>
            <Text type="subhead" color="ink2">
              {link}
            </Text>
          </PressScale>
        )}
      </View>
      {children}
    </View>
  );
}

function Lines({ children }: { children: ReactNode[] }) {
  return (
    <View style={styles.lines}>
      {children.map((child, index) => (
        <Fragment key={index}>
          {index > 0 && <View style={styles.hairline} />}
          {child}
        </Fragment>
      ))}
    </View>
  );
}

const place = (position: number) => {
  const teens = position % 100 >= 11 && position % 100 <= 13;
  const ending = teens ? 'th' : (['th', 'st', 'nd', 'rd'][position % 10] ?? 'th');
  return `${position}${ending}`;
};

export function AmongFriends({ standing, myId }: { standing: NonNullable<HomeScroll['standing']>; myId: string }) {
  return (
    <Section title="Among friends" link={`${place(standing.position)} of ${standing.outOf}`} onPressLink={openBeen}>
      <Lines>
        {standing.nearest.map(({ person, position, value }) => {
          const isMe = person.id === myId;
          const name = isMe ? 'You' : person.name;
          return (
            <PressScale
              key={person.id}
              accessibilityLabel={`${place(position)}, ${name}, ${value} cities`}
              onPress={() => router.push(isMe ? '/profile' : '/friends')}
              style={styles.row}>
              <Text type="title3" color="ink3" style={styles.rank}>
                {position}
              </Text>
              <Avatar person={person} size={size.avatar} type="footnoteStrong" />
              <Text type={isMe ? 'headline' : 'body'} numberOfLines={1} style={styles.grow}>
                {name}
              </Text>
              <Text type="title2">{value}</Text>
            </PressScale>
          );
        })}
      </Lines>
    </Section>
  );
}

export function YourCities({ cities, total }: { cities: HomeScroll['bestCities']; total: number }) {
  const open = (city: City) => {
    const page = pageOf({ kind: 'city', city });
    page.remember();
    router.push(page.href);
  };
  return (
    <Section title="Your cities" link={`All ${total}`} onPressLink={openBeen}>
      <Lines>
        {cities.slice(0, 4).map(({ city, score }, index) => (
          <PressScale
            key={city.id}
            accessibilityLabel={`${index + 1}, ${city.name}, ${city.country}, ${score.toFixed(1)}`}
            onPress={() => open(city)}
            style={styles.row}>
            <Text type="title3" color="ink3" style={styles.rank}>
              {index + 1}
            </Text>
            <Thumbnail photo={city.photo} size={cityPicture} />
            <View style={styles.grow}>
              <Text>{city.name}</Text>
              <Text type="subhead" color="ink2">
                {city.country}
              </Text>
            </View>
            <Text type="title2">{score.toFixed(1)}</Text>
          </PressScale>
        ))}
      </Lines>
    </Section>
  );
}

export function Years({ years }: { years: HomeScroll['years'] }) {
  // They come newest first, and read left to right from the oldest.
  const shown = years.slice(0, bars.years).reverse();
  const most = Math.max(1, ...shown.map((year) => year.daysAway ?? 0));
  const thisYear = Number(today().slice(0, 4));
  return (
    <Section title="Days away, by year">
      <View style={styles.years}>
        {shown.map(({ year, daysAway }) => (
          <View
            key={year}
            accessible
            accessibilityLabel={`${year}, ${daysAway === null ? 'days unknown' : `${daysAway} days away`}`}
            style={styles.year}>
            <View
              style={[
                styles.bar,
                { height: Math.max(bars.shortest, ((daysAway ?? 0) / most) * bars.tallest) },
                year === thisYear && styles.barNow,
              ]}
            />
            <Text type="caption2" color="ink3">
              {String(year).slice(2)}
            </Text>
          </View>
        ))}
      </View>
    </Section>
  );
}

export function Lately({ activity }: { activity: HomeScroll['friendActivity'] }) {
  return (
    <Section title="Lately">
      <Lines>
        {activity.map(({ id, person, did, city }) => (
          <View key={id} style={styles.activity}>
            <Avatar person={person} size={size.avatar} type="footnoteStrong" />
            <Text type="subhead" style={styles.grow}>
              <Text type="subheadStrong">{person.name.split(' ')[0]}</Text>
              {did === 'ranked-city' ? ` ranked ${city.name}` : ` is back from ${city.name}`}
            </Text>
          </View>
        ))}
      </Lines>
    </Section>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  counts: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: screenMargin,
  },
  countsWrapped: { flexWrap: 'wrap', rowGap: space.s16 },
  countHalf: { width: '50%' },
  next: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s12,
    marginTop: space.s24,
    paddingHorizontal: screenMargin,
  },
  nextBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.s12 },
  invite: {
    marginTop: space.s20,
    marginHorizontal: screenMargin,
    paddingHorizontal: inviteCard.paddingX,
    paddingVertical: inviteCard.paddingY,
    borderRadius: inviteCard.radius,
    backgroundColor: colors.s1,
  },
  inviteWho: { flexDirection: 'row', alignItems: 'center', gap: space.s8 },
  inviteTitle: { marginTop: space.s4 },
  inviteButtons: { flexDirection: 'row', gap: space.s8, marginTop: space.s12 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginTop: space.s32,
    marginBottom: space.s8,
    paddingHorizontal: screenMargin,
  },
  lines: { paddingHorizontal: screenMargin },
  hairline: { height: size.hairline, backgroundColor: colors.line },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s12,
    minHeight: size.row,
    paddingVertical: space.s8,
  },
  rank: { minWidth: rankWidth },
  years: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: bars.gap,
    minHeight: bars.height,
    marginTop: space.s8,
    paddingHorizontal: screenMargin,
  },
  year: { flex: 1, alignItems: 'center', gap: space.s4 },
  bar: { alignSelf: 'stretch', borderRadius: bars.radius, backgroundColor: colors.s3 },
  barNow: { backgroundColor: colors.ink },
  activity: { flexDirection: 'row', gap: space.s12, paddingVertical: space.s12 },
});
