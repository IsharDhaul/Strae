import { impactAsync, ImpactFeedbackStyle } from 'expo-haptics';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform } from 'react-native';

import { CitySearch } from '@/components/onboarding/city-search';
import { useDraft } from '@/components/onboarding/draft';
import { Step } from '@/components/onboarding/step';
import { useHome } from '@/components/onboarding/use-home';
import { useSaveStep } from '@/components/onboarding/use-save-step';
import { Button } from '@/components/ui/button';
import { useEntry } from '@/hooks/use-entry';
import type { City } from '@/lib/cities';
import { MILES_AROUND_HOME, setHome } from '@/lib/home';

const done = 0.55;

/** 1.9 and 1.10. Home is saved on this phone and nowhere else (PRD rule 20). */
export default function HomeAreaScreen() {
  const { account } = useEntry();
  const { change } = useDraft();
  const { save, working, problem } = useSaveStep();
  const saved = useHome();
  const [picked, setPicked] = useState<City | null>(null);
  const [isTyping, setIsTyping] = useState(false);
  const city = isTyping ? null : (picked ?? saved ?? null);

  if (saved === undefined) return <Step title="Where is home?" done={done} />;

  if (!city) {
    return (
      <Step title="Where is home?" done={done}>
        <CitySearch
          label="City or town"
          onPick={(next) => {
            if (Platform.OS !== 'web') void impactAsync(ImpactFeedbackStyle.Light);
            setPicked(next);
            setIsTyping(false);
          }}
        />
      </Step>
    );
  }

  return (
    <Step
      title={city.name}
      message={`Trips start and end here. Home is never shown to anyone, and nothing within ${MILES_AROUND_HOME} miles of it is counted as travel.`}
      done={done}
      globe={{ at: 'high', home: city, nameHome: true, facing: city }}
      problem={problem}
      footer={
        <>
          <Button
            label="Continue"
            working={working}
            onPress={() => {
              if (!account) return;
              void save({ onboardingStep: 'travels-for' }, () => router.push('/travels-for'), async () => {
                await setHome(account.id, city.id);
                // They were worked out around the old home.
                if (city.id !== saved?.id) change({ trips: [], places: [] });
              });
            }}
          />
          <Button kind="text" label="Change" onPress={() => setIsTyping(true)} />
        </>
      }
    />
  );
}
