// Profile (mock 7.1) and Edit profile (7.2): the person's own globe, counts, trips, clips and story
// cards. The line under the name says who can see it, and is the way to change it. In a development
// build, strae://profile?sample=full shows made-up data.

import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { GearSix } from 'phosphor-react-native/src/icons/GearSix';
import { GlobeHemisphereWest } from 'phosphor-react-native/src/icons/GlobeHemisphereWest';
import { LockSimple } from 'phosphor-react-native/src/icons/LockSimple';
import { Users } from 'phosphor-react-native/src/icons/Users';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Toast, useToast } from '@/components/clip/toast';
import { CardsTab } from '@/components/profile/cards-tab';
import { ClipsTab } from '@/components/profile/clips-tab';
import { realProfile, type ProfileData, type ProfileSource } from '@/components/profile/data';
import { EditProfile } from '@/components/profile/edit-profile';
import { PersonHeader, type Count } from '@/components/profile/person-header';
import { asSampleName, homeSampleOf, sampleNames, sampleProfile, type SampleName } from '@/components/profile/sample';
import { SampleSwitch } from '@/components/profile/sample-switch';
import { avatar, globeShape, tabsTop, visibilityCard } from '@/components/profile/sizes';
import { TripsTab } from '@/components/profile/trips-tab';
import { joinedLine, placeParts, whoCanSee } from '@/components/profile/words';
import { useLoad, whatHappened } from '@/components/trips/use-load';
import { Button } from '@/components/ui/button';
import { NavButton } from '@/components/ui/nav-button';
import { PressScale } from '@/components/ui/press-scale';
import { Segmented } from '@/components/ui/segmented';
import { FailedState, LoadingShape, LoadingState, OfflineNotice } from '@/components/ui/states';
import { Text } from '@/components/ui/text';
import { BackButton, TopBar } from '@/components/ui/top-bar';
import { colors } from '@/constants/colors';
import { radius, screenMargin, size, space } from '@/constants/layout';
import { useEntry } from '@/hooks/use-entry';
import { currentHomes, pastHomes } from '@/lib/homes';
import type { Visibility } from '@/lib/shapes';

const tabs = [
  { value: 'trips', label: 'Trips' },
  { value: 'clips', label: 'Clips' },
  { value: 'cards', label: 'Cards' },
] as const;
type Tab = (typeof tabs)[number]['value'];

export default function ProfileScreen() {
  const params = useLocalSearchParams<{ sample?: string; tab?: string }>();
  const sample = asSampleName(params.sample);
  const source = useMemo(() => (sample ? sampleProfile(sample) : realProfile), [sample]);
  const firstTab = tabs.find((tab) => tab.value === params.tab)?.value ?? 'trips';
  // A fresh screen for each, so nothing made up is ever left beside what is real.
  return <ProfileView key={sample ?? 'mine'} source={source} sample={sample} firstTab={firstTab} />;
}

type ProfileViewProps = { source: ProfileSource; sample: SampleName | null; firstTab: Tab };

function ProfileView({ source, sample, firstTab }: ProfileViewProps) {
  const { bottom } = useSafeAreaInsets();
  const isFocused = useIsFocused();
  const { settle } = useEntry();
  const { toast, showToast } = useToast();
  const { data, error, reload } = useLoad(source.load);
  const [tab, setTab] = useState<Tab>(firstTab);
  const [isEditing, setIsEditing] = useState(false);

  // The same cities must stay the same object, or every reload would start the globe again.
  const globeKey = data ? JSON.stringify(data.globe) : null;
  const globe = useMemo(() => (globeKey ? (JSON.parse(globeKey) as ProfileData['globe']) : null), [globeKey]);
  const homesKey = data?.homes ? JSON.stringify(data.homes) : null;
  const marks = useMemo(() => {
    const homes = homesKey ? (JSON.parse(homesKey) as NonNullable<ProfileData['homes']>) : null;
    return homes && { homes: currentHomes(homes), pastHomes: pastHomes(homes) };
  }, [homesKey]);

  return (
    <View style={styles.screen}>
      {data === null ? (
        <ProfileMessage error={error} onRetry={() => void reload()} />
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: bottom + space.s40 }} showsVerticalScrollIndicator={false}>
          <PersonHeader
            data={globe}
            homes={marks?.homes}
            pastHomes={marks?.pastHomes}
            person={data.account}
            line={joinedLine(data.account.username, data.account.joinedOn)}
            active={isFocused && !isEditing}
            counts={countsOf(data)}
            actions={
              <>
                <Button label="Edit" kind="secondary" size="medium" onPress={() => setIsEditing(true)} />
                <PressScale
                  accessibilityLabel={friendsLabel(data)}
                  hitSlop={(size.touch - size.button.medium) / 2}
                  onPress={() => router.push(sample ? { pathname: '/friends', params: { sample: 'full' } } : '/friends')}
                  style={styles.friends}>
                  <Users size={size.iconSmall} color={colors.ink} />
                  <Text type="subheadStrong">{data.friendCount.toLocaleString('en-US')}</Text>
                </PressScale>
              </>
            }>
            <View style={styles.under}>
              {error && <OfflineNotice message={whatHappened(error, 'This is your profile as it was.')} />}
              <WhoCanSee visibility={data.account.visibility} />
            </View>
          </PersonHeader>

          <View style={styles.tabs}>
            <Segmented label="Show" options={tabs} value={tab} onChange={setTab} />
          </View>
          <View style={styles.tab}>
            {tab === 'trips' && <TripsTab trips={data.trips} homeSample={sample && homeSampleOf(sample)} />}
            {tab === 'clips' && <ClipsTab source={source} account={data.account} showToast={showToast} />}
            {tab === 'cards' && <CardsTab source={source} />}
          </View>
          {sample && <SampleSwitch names={sampleNames} current={sample} />}
        </ScrollView>
      )}

      <View style={styles.bar}>
        <TopBar
          left={<BackButton />}
          right={
            <NavButton
              label="Settings"
              icon={<GearSix size={size.iconSmall} color={colors.ink} />}
              onPress={() => router.push('/settings')}
            />
          }
        />
      </View>
      {data === null && sample && (
        <View style={styles.switch}>
          <SampleSwitch names={sampleNames} current={sample} />
        </View>
      )}

      {data && (
        <EditProfile
          visible={isEditing}
          data={data}
          source={source}
          onClose={() => setIsEditing(false)}
          onSaved={(account) => {
            // So the initials on Home and Search follow a new name.
            if (!source.isSample) settle(account);
            void reload();
          }}
        />
      )}
      <Toast toast={toast} />
    </View>
  );
}

function countsOf({ globe: { counts }, standing }: ProfileData): Count[] {
  const number = (value: number) => value.toLocaleString('en-US');
  const numbers: Count[] = [
    { value: number(counts.cities), label: counts.cities === 1 ? 'city' : 'cities', spoken: '' },
    { value: number(counts.countries), label: counts.countries === 1 ? 'country' : 'countries', spoken: '' },
    {
      // A dash where it can't be known, for places added without dates.
      value: counts.daysAway === null ? '–' : number(counts.daysAway),
      label: counts.daysAway === 1 ? 'day away' : 'days away',
      spoken: counts.daysAway === null ? 'Days away unknown' : '',
    },
  ];
  if (standing) {
    const { number: position, ending } = placeParts(standing.position);
    const label = `of ${standing.outOf} friends`;
    numbers.push({ value: position, ending, label, spoken: `${position}${ending} ${label}` });
  }
  return numbers.map((count) => ({ ...count, spoken: count.spoken || `${count.value} ${count.label}` }));
}

const friendsLabel = ({ friendCount, requestCount }: ProfileData) =>
  [
    `Friends, ${friendCount}`,
    requestCount > 0 ? `${requestCount} ${requestCount === 1 ? 'request' : 'requests'} waiting` : null,
  ]
    .filter(Boolean)
    .join(', ');

const visibilityIcons = { 'only-me': LockSimple, friends: Users, everyone: GlobeHemisphereWest } as const;

/** Who can see all this. Changing it is on Privacy, in Settings (S14). */
function WhoCanSee({ visibility }: { visibility: Visibility }) {
  const Icon = visibilityIcons[visibility];
  return (
    <PressScale
      accessibilityLabel={`${whoCanSee[visibility]}. Change`}
      onPress={() => router.push('/settings')}
      style={styles.whoCanSee}>
      <Icon size={size.iconSmall} color={colors.ink2} />
      <Text type="subhead" style={styles.grow}>
        {whoCanSee[visibility]}
      </Text>
      <Text type="subhead" color="ink2">
        Change
      </Text>
    </PressScale>
  );
}

/** In place of the page: the shapes of what is coming, or what went wrong. */
function ProfileMessage({ error, onRetry }: { error: ReturnType<typeof useLoad>['error']; onRetry: () => void }) {
  const { top } = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  if (error) {
    const isSignedOut = error.reason === 'signed-out';
    return (
      <View style={[styles.failed, { paddingTop: top + size.navButton + space.s40 }]}>
        <FailedState
          title={isSignedOut ? 'You’re signed out' : 'Your profile didn’t load'}
          message={isSignedOut ? 'Sign in again to see your profile. Nothing of yours is lost.' : whatHappened(error, 'Nothing of yours is lost.')}
          onRetry={onRetry}
        />
      </View>
    );
  }
  const globeHeight = width * globeShape.height;
  const globeSize = width * globeShape.radius * 2;
  return (
    <LoadingState>
      <View style={[styles.loadingGlobe, { height: globeHeight }]}>
        <View style={{ marginTop: width * (globeShape.middle - globeShape.radius) }}>
          <LoadingShape width={globeSize} height={globeSize} radius={radius.capsule} />
        </View>
      </View>
      <View style={styles.loadingUnder}>
        <View style={styles.loadingPhoto}>
          <LoadingShape width={avatar.size} height={avatar.size} radius={radius.capsule} />
        </View>
        <LoadingShape width="50%" height={space.s32} />
        <LoadingShape width="70%" height={space.s16} />
        <LoadingShape width="100%" height={space.s56} radius={visibilityCard.radius} />
        <View style={styles.loadingCounts}>
          {[0, 1, 2, 3].map((count) => (
            <View key={count} style={styles.loadingCount}>
              <LoadingShape width={54} height={34} />
              <LoadingShape width={44} height={10} />
            </View>
          ))}
        </View>
      </View>
    </LoadingState>
  );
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
  friends: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s8,
    minHeight: size.button.medium,
    paddingHorizontal: size.buttonPadding.medium,
    borderRadius: radius.capsule,
    backgroundColor: colors.s2,
  },
  under: {
    gap: space.s12,
    marginTop: space.s16,
    paddingHorizontal: screenMargin,
  },
  whoCanSee: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: visibilityCard.gap,
    minHeight: size.row,
    paddingHorizontal: visibilityCard.paddingX,
    paddingVertical: visibilityCard.paddingY,
    borderRadius: visibilityCard.radius,
    backgroundColor: colors.s1,
  },
  grow: {
    flex: 1,
  },
  tabs: {
    marginTop: tabsTop,
    paddingHorizontal: screenMargin,
  },
  tab: {
    marginTop: space.s16,
    paddingHorizontal: screenMargin,
  },
  failed: {
    paddingHorizontal: screenMargin,
  },
  switch: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: space.s56,
  },
  loadingGlobe: {
    alignItems: 'center',
    overflow: 'hidden',
  },
  loadingUnder: {
    gap: space.s12,
    paddingHorizontal: screenMargin,
  },
  loadingPhoto: {
    marginTop: -avatar.rise,
  },
  loadingCounts: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: space.s8,
  },
  loadingCount: {
    gap: space.s8,
  },
});
