import { router } from 'expo-router';
import { useState, type ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { space } from '@/constants/layout';
import { sendCode } from '@/lib/data/account';
import type { CodeAddress } from '@/lib/shapes';

import { useDraft } from './draft';
import { Field } from './field';
import { RESEND_SECONDS } from './sizes';
import { Step } from './step';
import { problemWith, reasonOf, sentTo } from './words';

type AddressStepProps = {
  title: string;
  message: string;
  /** Null until what is typed could be real */
  address: CodeAddress | null;
  /** A mistake that can be seen without asking anyone */
  slip?: string | null;
  /** Said when this way in is switched off in Supabase */
  notAllowed: string;
  field: ComponentProps<typeof Field>;
};

/** 1.3: asks where to send the code, and sends it. */
export function AddressStep({ title, message, address, slip = null, notAllowed, field }: AddressStepProps) {
  const { draft, change } = useDraft();
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const send = async () => {
    if (!address || working) return;
    // Coming back here and pressing Continue again: the code they have still works.
    const isSame = draft.address !== null && sentTo(draft.address) === sentTo(address);
    if (isSame && Date.now() - draft.sentAt < RESEND_SECONDS * 1000) {
      router.push('/code');
      return;
    }
    setWorking(true);
    setProblem(null);
    try {
      await sendCode(address);
      change({ address, sentAt: Date.now() });
      router.push('/code');
    } catch (error) {
      setProblem(
        reasonOf(error) === 'not-allowed' ? notAllowed : problemWith(error, 'The code was not sent. Try again.'),
      );
    }
    setWorking(false);
  };

  return (
    <Step
      title={title}
      message={message}
      done={0.1}
      problem={slip ?? problem}
      footer={<Button label="Continue" disabled={!address} working={working} onPress={send} />}>
      <View style={styles.field}>
        <Field
          {...field}
          autoFocus
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={send}
          onChangeText={(text) => {
            setProblem(null);
            field.onChangeText?.(text);
          }}
        />
      </View>
    </Step>
  );
}

const styles = StyleSheet.create({
  field: {
    marginTop: space.s32,
  },
});
