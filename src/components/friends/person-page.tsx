// Someone else's page (7.6): their globe and counts, as far as they allow, with the overlap between
// the two of you pulled out. Friends see cities, counts and scores, never dates or photos (PRD rule
// 21), so the globe here has lights and no routes.
//
// "Compare" on the mock opens Compare globes (7.7), which is only proposed, so it is left out.

import { Redirect, router, useIsFocused } from 'expo-router';
import { Check } from 'phosphor-react-native/src/icons/Check';
import { DotsThree } from 'phosphor-react-native/src/icons/DotsThree';
import { EyeSlash } from 'phosphor-react-native/src/icons/EyeSlash';
import { UserMinus } from 'phosphor-react-native/src/icons/UserMinus';
import { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ClipSheet, SheetRow, SheetRows } from '@/components/clip/clip-sheet';
import { Toast, useToast } from '@/components/clip/toast';
import { failureWords } from '@/components/clip/words';
import type { FriendsSource, PersonAndPlace } from '@/components/friends/data';
import { cityChip, cityPicture, rankWidth, sectionTop } from '@/components/friends/sizes';
import { firstName, possessive } from '@/components/friends/words';
import type { GlobeProps } from '@/components/globe';
import { pageOf } from '@/components/place/subject';
import { PersonHeader, type Count } from '@/components/profile/person-header';
import { avatar, globeShape } from '@/components/profile/sizes';
import { joinedLine, placeParts } from '@/components/profile/words';
import { confirm } from '@/components/trip/confirm';
import { Thumbnail } from '@/components/trips/photo';
import { useLoad, whatHappened } from '@/components/trips/use-load';
import { Button } from '@/components/ui/button';
import { NavButton } from '@/components/ui/nav-button';
import { PressScale } from '@/components/ui/press-scale';
import { EmptyState, FailedState, LoadingShape, LoadingState, OfflineNotice } from '@/components/ui/states';
import { Text } from '@/components/ui/text';
import { BackButton, TopBar } from '@/components/ui/top-bar';
import { colors } from '@/constants/colors';
import { radius, screenMargin, size, space } from '@/constants/layout';
import type { City } from '@/lib/shapes';

type Menu = 'closed' | 'open' | 'leaving';

export function PersonPage({ source, personId }: { source: FriendsSource; personId: string }) {
  const { top, bottom } = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isFocused = useIsFocused();
  const { toast, showToast } = useToast();
  const load = useCallback(() => source.getPerson(personId), [source, personId]);
  const { data, error, reload } = useLoad(load);
  const [menu, setMenu] = useState<Menu>('closed');
  const [afterMenu, setAfterMenu] = useState<'remove' | 'hide' | null>(null);
  const [working, setWorking] = useState(false);

  // The same cities must stay the same object, or every reload would start the globe again.
  const citiesKey = data?.globe ? JSON.stringify(data.globe.cities) : null;
  const globe = useMemo((): GlobeProps['data'] => {
    if (citiesKey === null) return null;
    const cities = JSON.parse(citiesKey) as City[];
    // Lights only: no routes, because a route would say when and in what order.
    return {
      counts: { cities: cities.length, countries: 0, daysAway: null, miles: 0 },
      lights: cities.map((city) => ({ city, pastTripIds: [] })),
      rings: [],
      routes: [],
    };
  }, [citiesKey]);

  if (data === null) {
    return (
      <View style={styles.screen}>
        <TopBar left={<BackButton />} />
        {error?.reason === 'not-found' ? (
          <EmptyState title="This person isn’t here" message="They may have left Strae, or the link may be wrong." />
        ) : error ? (
          <View style={styles.failed}>
            <FailedState
              title={error.reason === 'signed-out' ? 'You’re signed out' : 'This page didn’t load'}
              message={
                error.reason === 'signed-out'
                  ? 'Sign in again to see your friends. Nothing of yours is lost.'
                  : whatHappened(error, 'Nothing of yours is lost.')
              }
              onRetry={() => void reload()}
            />
          </View>
        ) : (
          <LoadingState>
            {/* Where the photo will sit once the globe above it is drawn. */}
            <View style={[styles.loading, { marginTop: Math.max(0, width * globeShape.height - avatar.rise - top - size.navButton) }]}>
              <LoadingShape width={avatar.size} height={avatar.size} radius={radius.capsule} />
              <LoadingShape width="65%" height={space.s32} />
              <LoadingShape width="50%" height={space.s16} />
              <LoadingShape width="100%" height={space.s56} />
            </View>
          </LoadingState>
        )}
      </View>
    );
  }

  const { person, relation } = data;
  // Their own link opens their own profile.
  if (relation === 'me') return <Redirect href="/profile" />;
  const first = firstName(person);

  const run = async (action: () => Promise<void>, worked: string | null, didNot: string) => {
    setWorking(true);
    try {
      await action();
      await reload();
      if (worked !== null) showToast({ text: worked, worked: true });
    } catch (failure) {
      showToast({ text: failureWords(failure, 'do that.', didNot) });
    }
    setWorking(false);
  };

  const add = () =>
    run(
      () => source.sendRequest(person.id),
      relation === 'request-received' ? `You and ${first} are friends` : `Request sent to ${first}`,
      'The request wasn’t sent.',
    );

  const remove = () => {
    if (relation === 'request-sent') {
      return void run(() => source.removeFriend(person.id), 'Request taken back', 'The request is still waiting.');
    }
    confirm({
      title: `Remove ${first} as a friend?`,
      message: `You stop seeing each other’s globes and counts, and ${first} leaves your boards. ${first} isn’t told.`,
      action: 'Remove friend',
      onConfirm: () => void run(() => source.removeFriend(person.id), `${first} is no longer a friend`, `${first} is still a friend.`),
    });
  };

  const hide = () =>
    run(
      () => source.setHiddenFromBoards(person.id, !data.isHiddenFromMyBoards),
      data.isHiddenFromMyBoards ? `${first} is back on your boards` : `${first} is off your boards`,
      'Your boards didn’t change.',
    );

  const hasMenu = relation === 'friend' || relation === 'request-sent';
  const openCity = (city: City) => {
    const page = pageOf({ kind: 'city', city });
    page.remember();
    router.push(page.href);
  };
  const bothScored = data.globe?.bothBeen
    .flatMap(({ city, myScore, theirScore }) => (myScore !== null && theirScore !== null ? [{ city, myScore, theirScore }] : []))
    .sort((a, b) => b.myScore - a.myScore)[0];

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={{ paddingBottom: bottom + space.s40 }} showsVerticalScrollIndicator={false}>
        <PersonHeader
          data={globe}
          person={person}
          line={joinedLine(person.username, data.joinedIn)}
          active={isFocused}
          counts={data.globe && countsOf(data)}
          actions={
            relation === 'friend' ? (
              <PressScale
                accessibilityLabel={`Friends with ${first}. More`}
                hitSlop={(size.touch - size.button.medium) / 2}
                onPress={() => setMenu('open')}
                style={styles.chip}>
                <Check size={size.chevron} color={colors.ink} weight="bold" />
                <Text type="subheadStrong">Friends</Text>
              </PressScale>
            ) : relation === 'request-sent' ? (
              <Button label="Requested" kind="secondary" size="medium" onPress={() => setMenu('open')} />
            ) : (
              <Button
                label={relation === 'request-received' ? 'Accept' : 'Add'}
                accessibilityLabel={`${relation === 'request-received' ? 'Accept' : 'Add'} ${person.name}`}
                size="medium"
                working={working}
                onPress={() => void add()}
              />
            )
          }>
          {(error || !data.globe) && (
            <View style={styles.notes}>
              {error && <OfflineNotice message={whatHappened(error, 'This is the page as it was.')} />}
              {!data.globe && (
                <Text color="ink2">
                  {relation === 'friend'
                    ? `${possessive(first)} globe is private, so there are no cities or counts to show.`
                    : 'Friends see each other’s cities, counts and scores, if they choose to share them.'}
                </Text>
              )}
            </View>
          )}
        </PersonHeader>

        {data.globe && data.globe.bothBeen.length > 0 && (
          <View style={styles.section}>
            <Text type="title2" accessibilityRole="header">
              You’ve both been to
            </Text>
            <View style={styles.chips}>
              {data.globe.bothBeen.map(({ city }) => (
                <PressScale
                  key={city.id}
                  accessibilityLabel={city.name}
                  hitSlop={(size.touch - cityChip.height) / 2}
                  onPress={() => openCity(city)}
                  style={styles.cityChip}>
                  <Text type="subhead">{city.name}</Text>
                </PressScale>
              ))}
            </View>
            {bothScored && (
              <Text type="footnote" color="ink2" style={styles.scores}>
                {`You scored ${bothScored.city.name} ${bothScored.myScore.toFixed(1)}. ${first} gave it ${bothScored.theirScore.toFixed(1)}.`}
              </Text>
            )}
          </View>
        )}

        {data.globe && data.globe.topCities.length > 0 && (
          <View style={styles.section}>
            <Text type="title2" accessibilityRole="header" style={styles.sectionTitle}>
              {`${possessive(first)} top cities`}
            </Text>
            {data.globe.topCities.map(({ city, score }, index) => (
              <View key={city.id}>
                {index > 0 && <View style={styles.hairline} />}
                <PressScale
                  accessibilityLabel={`${index + 1}, ${city.name}, ${city.country}, ${score.toFixed(1)}`}
                  onPress={() => openCity(city)}
                  style={styles.cityRow}>
                  <Text type="title3" color="ink3" style={styles.rank}>
                    {index + 1}
                  </Text>
                  <Thumbnail photo={city.photo} size={cityPicture} />
                  <View style={styles.grow}>
                    <Text numberOfLines={1}>{city.name}</Text>
                    <Text type="subhead" color="ink2" numberOfLines={1}>
                      {city.country}
                    </Text>
                  </View>
                  <Text type="title2">{score.toFixed(1)}</Text>
                </PressScale>
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      <View style={[styles.bar, { minHeight: top }]}>
        <TopBar
          left={<BackButton />}
          right={
            hasMenu && (
              <NavButton
                label="More"
                icon={<DotsThree size={size.icon} color={colors.ink} weight="bold" />}
                onPress={() => setMenu('open')}
              />
            )
          }
        />
      </View>

      {menu !== 'closed' && (
        <ClipSheet
          visible={menu === 'open'}
          onClose={() => setMenu('leaving')}
          // What was picked waits until the menu has gone, because iOS can't show an alert while a sheet is leaving.
          onClosed={() => {
            setMenu('closed');
            if (afterMenu === 'remove') remove();
            if (afterMenu === 'hide') void hide();
            setAfterMenu(null);
          }}>
          <SheetRows inset>
            {relation === 'friend' && (
              <SheetRow
                title={data.isHiddenFromMyBoards ? 'Show on your boards' : 'Hide from your boards'}
                subtitle={`${first} isn’t told`}
                leading={<EyeSlash size={size.icon} color={colors.ink} />}
                onPress={() => {
                  setAfterMenu('hide');
                  setMenu('leaving');
                }}
              />
            )}
            <SheetRow
              title={relation === 'friend' ? 'Remove friend' : 'Take back request'}
              destructive
              leading={<UserMinus size={size.icon} color={colors.red} />}
              onPress={() => {
                setAfterMenu('remove');
                setMenu('leaving');
              }}
            />
          </SheetRows>
        </ClipSheet>
      )}
      <Toast toast={toast} />
    </View>
  );
}

function countsOf({ globe, place, person }: PersonAndPlace): Count[] | null {
  if (!globe) return null;
  const { cities, countries, daysAway } = globe.counts;
  const number = (value: number) => value.toLocaleString('en-US');
  const numbers: Count[] = [
    { value: number(cities), label: cities === 1 ? 'city' : 'cities', spoken: '' },
    { value: number(countries), label: countries === 1 ? 'country' : 'countries', spoken: '' },
    {
      // A dash where it can't be known, for places added without dates.
      value: daysAway === null ? '–' : number(daysAway),
      label: daysAway === 1 ? 'day away' : 'days away',
      spoken: daysAway === null ? 'Days away unknown' : '',
    },
  ];
  if (place !== null) {
    const { number: position, ending } = placeParts(place);
    numbers.push({ value: position, ending, label: 'of your friends', spoken: `${firstName(person)} is ${position}${ending} of your friends` });
  }
  return numbers.map((count) => ({ ...count, spoken: count.spoken || `${count.value} ${count.label}` }));
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  bar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    pointerEvents: 'box-none',
  },
  failed: {
    marginTop: space.s56,
    paddingHorizontal: screenMargin,
  },
  loading: {
    gap: space.s12,
    paddingHorizontal: screenMargin,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s8,
    minHeight: size.button.medium,
    paddingHorizontal: size.buttonPadding.medium,
    borderRadius: radius.capsule,
    backgroundColor: colors.s2,
  },
  notes: {
    gap: space.s12,
    marginTop: space.s12,
    paddingHorizontal: screenMargin,
  },
  section: {
    marginTop: sectionTop,
    paddingHorizontal: screenMargin,
  },
  sectionTitle: {
    marginBottom: space.s8,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: cityChip.gap,
    marginTop: space.s16,
  },
  cityChip: {
    minHeight: cityChip.height,
    justifyContent: 'center',
    paddingHorizontal: cityChip.padding,
    borderRadius: radius.capsule,
    backgroundColor: colors.s2,
  },
  scores: {
    marginTop: space.s12,
  },
  cityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s12,
    minHeight: size.row + space.s4,
    paddingVertical: space.s8,
  },
  rank: {
    width: rankWidth,
  },
  grow: {
    flex: 1,
  },
  hairline: {
    height: size.hairline,
    backgroundColor: colors.line,
  },
});
