import { impactAsync, ImpactFeedbackStyle } from 'expo-haptics';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform } from 'react-native';

import { CitySearch } from '@/components/onboarding/city-search';
import { useDraft } from '@/components/onboarding/draft';
import { Step } from '@/components/onboarding/step';
import { useHomes } from '@/components/onboarding/use-home';
import { useSaveStep } from '@/components/onboarding/use-save-step';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { space } from '@/constants/layout';
import { useEntry } from '@/hooks/use-entry';
import type { City } from '@/lib/cities';
import { setHome, setOtherHomes } from '@/lib/home';
import { isNearAny, MILES_AROUND_HOME } from '@/lib/homes';

const done = 0.55;

/** 1.9 and 1.10. Home is saved on this phone and nowhere else (PRD rule 20). */
export default function HomeAreaScreen() {
  const { account } = useEntry();
  const { change } = useDraft();
  const { save, working, problem } = useSaveStep();
  const homes = useHomes();
  const saved = homes === undefined ? undefined : (homes?.main ?? null);
  const [picked, setPicked] = useState<City | null>(null);
  const [isTyping, setIsTyping] = useState(false);
  // Undefined until it is changed here, and null once it is removed.
  const [pickedSecond, setPickedSecond] = useState<City | null | undefined>(undefined);
  const [isAddingSecond, setIsAddingSecond] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const city = isTyping ? null : (picked ?? saved ?? null);

  if (saved === undefined) return <Step title="Where is home?" done={done} />;

  if (!city) {
    return (
      <Step title="Where is home?" done={done}>
        <CitySearch
          onPick={(next) => {
            if (Platform.OS !== 'web') void impactAsync(ImpactFeedbackStyle.Light);
            setPicked(next);
            setIsTyping(false);
          }}
        />
      </Step>
    );
  }

  const savedSecond = homes?.others.find(({ to }) => to === null)?.city ?? null;
  const chosen = pickedSecond === undefined ? savedSecond : pickedSecond;
  // Covered already, if home has moved next to it.
  const second = chosen && !isNearAny([city], chosen) ? chosen : null;

  if (isAddingSecond) {
    return (
      <Step
        title="Where else do you live?"
        message="Such as the city you study in. Going between the two isn’t a trip."
        done={done}
        footer={<Button kind="text" label="Only one home" onPress={() => { setNote(null); setIsAddingSecond(false); }} />}>
        <CitySearch
          onPick={(next) => {
            if (isNearAny([city], next)) {
              setNote(`${next.name} is within ${MILES_AROUND_HOME} miles of ${city.name}, so it’s already covered.`);
              return;
            }
            if (Platform.OS !== 'web') void impactAsync(ImpactFeedbackStyle.Light);
            setNote(null);
            setPickedSecond(next);
            setIsAddingSecond(false);
          }}
        />
        {note && (
          <Text type="footnote" color="ink2" accessibilityLiveRegion="polite" style={{ marginTop: space.s12 }}>
            {note}
          </Text>
        )}
      </Step>
    );
  }

  return (
    <Step
      title={second ? `${city.name} and ${second.name}` : city.name}
      message={
        second
          ? `Trips start and end in either, and going between them isn’t one. Your homes are never shown to anyone, and nothing within ${MILES_AROUND_HOME} miles of them is counted as travel.`
          : `Trips start and end here. Home is never shown to anyone, and nothing within ${MILES_AROUND_HOME} miles of it is counted as travel.`
      }
      done={done}
      globe={{ at: 'high', homes: second ? [city, second] : [city], nameHome: true, facing: city }}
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
                // Past homes stay as they were.
                const past = homes?.others.filter(({ to }) => to !== null) ?? [];
                await setOtherHomes(account.id, [...(second ? [{ city: second, from: null, to: null }] : []), ...past]);
                if (city.id !== saved?.id || second?.id !== savedSecond?.id) change({ trips: [], places: [] });
              });
            }}
          />
          <Button
            kind="text"
            label={second ? `Remove ${second.name}` : 'I live in a second city too'}
            onPress={() => (second ? setPickedSecond(null) : setIsAddingSecond(true))}
          />
          <Button kind="text" label={second ? `Change ${city.name}` : 'Change'} onPress={() => setIsTyping(true)} />
        </>
      }
    />
  );
}
