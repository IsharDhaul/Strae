import { useState } from 'react';

import { AddressStep } from '@/components/onboarding/address-step';
import { isUsNumber, usDigits, usNumber } from '@/components/onboarding/words';

/** 1.3 */
export default function PhoneScreen() {
  const [digits, setDigits] = useState('');
  const isWhole = digits.length === 10;

  return (
    <AddressStep
      title="What’s your number?"
      message="We text a six-digit code. US numbers only for now."
      address={isUsNumber(digits) ? { kind: 'phone', phone: `+1${digits}` } : null}
      slip={isWhole && !isUsNumber(digits) ? 'That isn’t a US number. Check the digits.' : null}
      notAllowed="Phone codes aren’t on yet. Go back and use another way in."
      field={{
        label: 'Mobile number',
        prefix: '+1 ',
        value: usNumber(digits),
        onChangeText: (text) => setDigits(usDigits(text)),
        keyboardType: 'number-pad',
        autoComplete: 'tel',
        textContentType: 'telephoneNumber',
      }}
    />
  );
}
