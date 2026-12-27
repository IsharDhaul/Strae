import { Redirect } from 'expo-router';

import { stepScreens } from '@/components/onboarding/steps';
import { useEntry } from '@/hooks/use-entry';

/** The app opens on Home, on Welcome, or on the step of sign-up someone had reached. */
export default function Index() {
  const { stage, account } = useEntry();
  if (stage === 'in') return <Redirect href="/home" />;
  const step = account?.onboardingStep;
  return <Redirect href={step && step !== 'done' ? stepScreens[step] : '/welcome'} />;
}
