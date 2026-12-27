import { useState } from 'react';

import { AddressStep } from '@/components/onboarding/address-step';
import { isEmail } from '@/components/onboarding/words';

/** The email form of 1.3. The mock says it is the same step with an address in place of a number. */
export default function EmailScreen() {
  const [text, setText] = useState('');
  const email = text.trim();

  return (
    <AddressStep
      title="What’s your email?"
      message="We send a six-digit code."
      address={isEmail(email) ? { kind: 'email', email } : null}
      notAllowed="Email codes aren’t on yet. Go back and use another way in."
      field={{
        label: 'Email address',
        value: text,
        onChangeText: setText,
        keyboardType: 'email-address',
        autoCapitalize: 'none',
        autoComplete: 'email',
        textContentType: 'emailAddress',
      }}
    />
  );
}
