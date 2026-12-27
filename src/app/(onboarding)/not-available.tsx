import { router } from 'expo-router';

import { Step } from '@/components/onboarding/step';
import { Button } from '@/components/ui/button';

/** 1.6. It must not say which age would have worked. Nothing is left to go back to. */
export default function NotAvailableScreen() {
  return (
    <Step
      title="Strae isn’t available for your age yet"
      message="We haven’t created an account, and what you entered has been deleted from this iPhone."
      footer={<Button kind="secondary" label="Close" onPress={() => router.replace('/welcome')} />}
    />
  );
}
