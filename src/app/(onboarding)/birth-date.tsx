import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { DateWheel } from '@/components/onboarding/date-wheel';
import { useDraft } from '@/components/onboarding/draft';
import { Step } from '@/components/onboarding/step';
import { TermsLine } from '@/components/onboarding/terms-line';
import { useCompleteSignup } from '@/components/onboarding/use-sign-in';
import { hasTurned } from '@/components/onboarding/words';
import { Button } from '@/components/ui/button';
import { space } from '@/constants/layout';
import { today } from '@/lib/dates';

/** 1.5. No minimum age is shown, so nobody is nudged to pick another year. */
export default function BirthDateScreen() {
  const { draft, change } = useDraft();
  const { complete, working, problem } = useCompleteSignup();
  const [last] = useState(today);
  const year = Number(last.slice(0, 4));
  // Only where the wheel starts. It has to be turned before it counts as an answer.
  const [start] = useState(`${year - 18}-01-01`);

  const next = () => {
    const { birthDate } = draft;
    if (!birthDate) return;
    // 1.7 comes before the account is made, so Back can still correct the date.
    if (hasTurned(16, birthDate) && !hasTurned(18, birthDate)) router.push('/under-18');
    else void complete(birthDate);
  };

  return (
    <Step
      title="When were you born?"
      message="Asked once, to set up the right account."
      done={0.3}
      problem={problem}
      footer={
        <>
          {!draft.sawTerms && <TermsLine />}
          <Button label="Continue" disabled={!draft.birthDate} working={working} onPress={next} />
        </>
      }>
      <View style={styles.wheel}>
        <DateWheel
          day={draft.birthDate ?? start}
          first={`${year - 119}-01-01`}
          last={last}
          onChange={(birthDate) => change({ birthDate })}
        />
      </View>
    </Step>
  );
}

const styles = StyleSheet.create({
  wheel: {
    marginTop: space.s24,
  },
});
