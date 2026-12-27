import { Redirect } from 'expo-router';

import { useDraft } from '@/components/onboarding/draft';
import { Facts } from '@/components/onboarding/facts';
import { Step } from '@/components/onboarding/step';
import { useCompleteSignup } from '@/components/onboarding/use-sign-in';
import { Button } from '@/components/ui/button';

const facts = [
  ['Your globe', 'Seen only by friends you approve'],
  ['Boards', 'Friends only, never campus or everyone'],
  ['Posting clips', 'Off'],
  ['Nightlife', 'Not shown'],
  ['Location', 'Never tracked'],
] as const;

/** 1.7, once, for 16 and 17. */
export default function UnderEighteenScreen() {
  const { draft } = useDraft();
  const { complete, working, problem } = useCompleteSignup();
  const { birthDate } = draft;
  // Cleared while this screen is still on its way out, or never entered.
  if (!birthDate) return <Redirect href="/welcome" />;

  return (
    <Step
      title="A few things wait until you’re 18"
      message="Everything else is the same app."
      done={0.34}
      problem={problem}
      footer={<Button label="Continue" working={working} onPress={() => complete(birthDate)} />}>
      <Facts facts={facts} />
    </Step>
  );
}
