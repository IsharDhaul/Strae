import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { answers, lit } from '@/components/onboarding/answers';
import { bestView, globeOf } from '@/components/onboarding/globe-data';
import { spins } from '@/components/onboarding/sizes';
import { Step } from '@/components/onboarding/step';
import { useSaveStep } from '@/components/onboarding/use-save-step';
import { Button } from '@/components/ui/button';
import { NavButton } from '@/components/ui/nav-button';
import { Segmented } from '@/components/ui/segmented';
import { Text } from '@/components/ui/text';
import { space } from '@/constants/layout';
import { useEntry } from '@/hooks/use-entry';
import type { Pace, TravelsWith } from '@/lib/shapes';

const company: { value: TravelsWith; label: string }[] = [
  { value: 'alone', label: 'Alone' },
  { value: 'friends', label: 'Friends' },
  { value: 'partner', label: 'A partner' },
];
const paces: { value: Pace; label: string }[] = [
  { value: 'relaxed', label: 'Relaxed' },
  { value: 'balanced', label: 'Balanced' },
  { value: 'packed', label: 'Packed' },
];
const means: Record<Pace, string> = {
  relaxed: 'Relaxed plans leave half of each day open.',
  balanced: 'Balanced plans have four or five stops a day.',
  packed: 'Packed plans have six or seven stops a day.',
};

/** 1.12. Both can be skipped. The globe turns as fast as the pace someone picks. */
export default function WithAndPaceScreen() {
  const { account } = useEntry();
  const { save, working, problem } = useSaveStep();
  const [travelsWith, setTravelsWith] = useState(account?.travelStyle.travelsWith ?? null);
  const [pace, setPace] = useState(account?.travelStyle.pace ?? null);

  const chosen = account?.travelStyle.travelsFor;
  const { data, facing } = useMemo(() => {
    const spots = new Set(answers.filter(({ value }) => chosen?.includes(value)).flatMap(({ places }) => places));
    const places = [...spots].map(lit);
    return { data: globeOf(places.map((city) => ({ id: `${city.id}`, cities: [city] })), null), facing: bestView(places) };
  }, [chosen]);

  const next = () => router.push('/photo-access');

  return (
    <Step
      title="Who with, and how fast?"
      done={0.78}
      globe={{ at: 'small', data, facing, names: 0, spin: pace ? spins[pace] : spins.slow }}
      end={<NavButton text="Skip" onPress={() => void save({ onboardingStep: 'past-trips' }, next)} />}
      problem={problem}
      footer={
        <Button
          label="Continue"
          working={working}
          onPress={() => {
            if (!account) return;
            void save({ travelStyle: { ...account.travelStyle, travelsWith, pace }, onboardingStep: 'past-trips' }, next);
          }}
        />
      }>
      <View style={styles.choice}>
        <Text type="footnote" color="ink3">
          Usually with
        </Text>
        <Segmented label="Usually with" options={company} value={travelsWith} onChange={setTravelsWith} />
      </View>
      <View style={styles.choice}>
        <Text type="footnote" color="ink3">
          Pace
        </Text>
        <Segmented label="Pace" options={paces} value={pace} onChange={setPace} />
      </View>
      {pace && (
        <Text type="footnote" color="ink3" accessibilityLiveRegion="polite" style={styles.means}>
          {means[pace]}
        </Text>
      )}
    </Step>
  );
}

const styles = StyleSheet.create({
  choice: {
    gap: space.s8,
    marginTop: space.s24,
  },
  means: {
    marginTop: space.s12,
  },
});
