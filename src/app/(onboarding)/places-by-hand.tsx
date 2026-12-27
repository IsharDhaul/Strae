import { impactAsync, ImpactFeedbackStyle } from 'expo-haptics';
import { Redirect, router } from 'expo-router';
import { Plus } from 'phosphor-react-native/src/icons/Plus';
import { X } from 'phosphor-react-native/src/icons/X';
import { useMemo, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { CitySearch } from '@/components/onboarding/city-search';
import { Counts } from '@/components/onboarding/counts';
import { useDraft } from '@/components/onboarding/draft';
import { bestView, globeOf, tripsOnGlobe } from '@/components/onboarding/globe-data';
import { GlobePage } from '@/components/onboarding/globe-page';
import { savePastTrips } from '@/components/onboarding/save-past-trips';
import { chip } from '@/components/onboarding/sizes';
import { Step } from '@/components/onboarding/step';
import { useHome } from '@/components/onboarding/use-home';
import { useSaveStep } from '@/components/onboarding/use-save-step';
import { howMany } from '@/components/onboarding/words';
import { Button } from '@/components/ui/button';
import { NavButton } from '@/components/ui/nav-button';
import { PressScale } from '@/components/ui/press-scale';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { radius, size, space } from '@/constants/layout';
import { citiesWithin, milesBetween, type City } from '@/lib/cities';
import metros from '@/lib/cities/metros.json';
import { MILES_AROUND_HOME } from '@/lib/home';
import { countsOf, stopsOf } from '@/lib/photo-import/trips';

const thousandsAround: Record<string, number | undefined> = metros;
const done = 0.94;
const mostNearby = 3;

/** 1.22 and 1.23: cities added one tap at a time, and the globe filling up. */
export default function PlacesByHandScreen() {
  const home = useHome();
  const { draft, change } = useDraft();
  const { save, working, problem } = useSaveStep();
  const [isAdding, setIsAdding] = useState(true);
  const [note, setNote] = useState<string | null>(null);
  const { places } = draft;

  const { data, totals } = useMemo(() => {
    const kept = draft.trips.filter(({ isOn }) => isOn);
    const all = new Map([...kept.flatMap((trip) => stopsOf(trip).map(({ city }) => city)), ...draft.places].map((city) => [city.id, city]));
    // A place with no dates has no route: nobody said how they got there.
    const { lights } = globeOf(draft.places.map((city) => ({ id: `by-hand-${city.id}`, cities: [city] })), null);
    const trips = globeOf(tripsOnGlobe(kept), home ?? null);
    return {
      data: { ...trips, lights: [...trips.lights, ...lights] },
      totals: {
        cities: all.size,
        countries: new Set([...all.values()].map(({ countryCode }) => countryCode)).size,
        daysAway: kept.length > 0 ? countsOf(kept).daysAway : null,
      },
    };
  }, [draft.places, draft.trips, home]);

  if (home === null) return <Redirect href="/home-area" />;

  const add = (city: City) => {
    if (home && milesBetween(home, city) <= MILES_AROUND_HOME) {
      setNote(`${city.name} is within ${MILES_AROUND_HOME} miles of home, so it isn’t counted.`);
      return;
    }
    setNote(null);
    if (Platform.OS !== 'web') void impactAsync(ImpactFeedbackStyle.Light);
    if (!places.some(({ id }) => id === city.id)) change({ places: [...places, city] });
    setIsAdding(false);
  };
  const finish = () =>
    void save({ onboardingStep: 'visibility' }, () => router.push('/who-can-see'), () =>
      savePastTrips(draft, (savedIds) => change({ savedIds })),
    );

  if (isAdding || places.length === 0) {
    return (
      <Step
        title="Where have you been?"
        done={done}
        end={
          places.length === 0 ? (
            <NavButton text="Skip" onPress={finish} />
          ) : (
            <NavButton text="Done" onPress={() => setIsAdding(false)} />
          )
        }
        problem={problem}>
        <CitySearch label="City or town" isSearch onPick={add} />
        {note && (
          <Text type="footnote" color="ink2" accessibilityLiveRegion="polite" style={styles.note}>
            {note}
          </Text>
        )}
        {places.length > 0 && (
          <>
            <View style={styles.chips}>
              {places.map((city) => (
                <PressScale
                  key={city.id}
                  accessibilityLabel={`Remove ${city.name}`}
                  hitSlop={(size.touch - chip.height) / 2}
                  onPress={() => change({ places: places.filter(({ id }) => id !== city.id) })}
                  style={[styles.chip, styles.added]}>
                  <Text type="subhead">{city.name}</Text>
                  <X size={chip.icon} color={colors.ink} />
                </PressScale>
              ))}
            </View>
            <Text type="footnote" color="ink3">
              {`${howMany(totals.cities, 'city', 'cities')}, ${howMany(totals.countries, 'country', 'countries')} so far`}
            </Text>
          </>
        )}
      </Step>
    );
  }

  const newest = places[places.length - 1];
  const nearby = home ? near(newest, places, home) : [];
  return (
    <GlobePage
      globe={{ at: 'high', data, home, facing: bestView([newest, ...places]), names: 5 }}
      done={done}
      canGoBack
      problem={problem}
      footer={
        <>
          <Button label="Done" working={working} onPress={finish} />
          <Button kind="text" label="Add another" onPress={() => setIsAdding(true)} />
          {draft.trips.length === 0 && (
            <Text type="footnote" color="ink3" style={styles.center}>
              You can turn on photo import later in Settings.
            </Text>
          )}
        </>
      }>
      <Counts {...totals} />
      {nearby.length > 0 && (
        <View>
          <Text type="footnote" color="ink3">
            {`Near ${newest.name}`}
          </Text>
          <View style={styles.chips}>
            {nearby.map((city) => (
              <PressScale
                key={city.id}
                accessibilityLabel={`Add ${city.name}`}
                hitSlop={(size.touch - chip.height) / 2}
                onPress={() => add(city)}
                style={[styles.chip, styles.offered]}>
                <Plus size={chip.icon} color={colors.ink} />
                <Text type="subhead">{city.name}</Text>
              </PressScale>
            ))}
          </View>
        </View>
      )}
    </GlobePage>
  );
}

/** The biggest cities within 50 miles that aren't on the list yet. */
function near(city: City, places: City[], home: City): City[] {
  const known = new Set(places.map(({ id }) => id));
  return citiesWithin(MILES_AROUND_HOME, city)
    .filter((other) => !known.has(other.id) && milesBetween(home, other) > MILES_AROUND_HOME)
    .filter(({ id }) => thousandsAround[id] !== undefined)
    .sort((a, b) => (thousandsAround[b.id] ?? 0) - (thousandsAround[a.id] ?? 0))
    .slice(0, mostNearby);
}

const styles = StyleSheet.create({
  note: {
    marginTop: space.s12,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.s8,
    marginTop: space.s8,
    marginBottom: space.s12,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s8,
    minHeight: chip.height,
    paddingHorizontal: space.s12,
    borderRadius: radius.capsule,
  },
  added: {
    backgroundColor: colors.s2,
  },
  offered: {
    borderWidth: 1,
    borderColor: colors.grabber,
  },
  center: {
    textAlign: 'center',
  },
});
