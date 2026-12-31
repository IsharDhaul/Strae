import { Check } from 'phosphor-react-native/src/icons/Check';
import { Redirect, router } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import { useDraft } from '@/components/onboarding/draft';
import { Field } from '@/components/onboarding/field';
import { Step } from '@/components/onboarding/step';
import { stepScreens } from '@/components/onboarding/steps';
import { problemWith, reasonOf } from '@/components/onboarding/words';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { space } from '@/constants/layout';
import { useEntry } from '@/hooks/use-entry';
import { isUsernameFree, updateAccount } from '@/lib/data/account';

// The database holds the same limits.
const NAME_MAX = 50;
const USERNAME = { min: 3, max: 30 };
/** Long enough that each letter doesn't ask the server. */
const TYPING_PAUSE_MS = 350;

type Answer = 'free' | 'taken' | 'unknown';

/** 1.8. Also where signing in leads, so someone who had got further is sent on from here. */
export default function NameScreen() {
  const { account, settle } = useEntry();
  const { draft } = useDraft();
  const usernameInput = useRef<ComponentRef<typeof TextInput>>(null);
  const [name, setName] = useState((account?.name || draft.suggestedName).slice(0, NAME_MAX));
  const [username, setUsername] = useState(account?.username ?? '');
  const [checked, setChecked] = useState<{ username: string; answer: Answer } | null>(null);
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const [reached] = useState(account?.onboardingStep ?? 'name');

  const isLongEnough = username.length >= USERNAME.min;
  const answer = checked?.username === username ? checked.answer : null;
  // An answer that never came doesn't hold anyone up, because saving checks again.
  const isReady = name.trim() !== '' && isLongEnough && (answer === 'free' || answer === 'unknown');

  useEffect(() => {
    if (!isLongEnough) return;
    let isCurrent = true;
    const tell = (next: Answer) => {
      if (isCurrent) setChecked({ username, answer: next });
    };
    const timer = setTimeout(() => {
      isUsernameFree(username).then(
        (free) => tell(free ? 'free' : 'taken'),
        (error) => {
          console.warn('The username could not be checked', error);
          tell('unknown');
        },
      );
    }, TYPING_PAUSE_MS);
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [username, isLongEnough]);

  const save = async () => {
    if (!isReady || working) return;
    setWorking(true);
    setProblem(null);
    try {
      settle(await updateAccount({ name: name.trim(), username, onboardingStep: 'home' }));
      router.push('/home-area');
    } catch (error) {
      const reason = reasonOf(error);
      if (reason === 'signed-out') {
        settle(null);
        return;
      }
      if (reason === 'not-allowed') setChecked({ username, answer: 'taken' });
      setProblem(
        reason === 'not-allowed'
          ? 'Someone took that username a moment ago. Try another.'
          : problemWith(error, 'Your name didn’t save. Try again.'),
      );
    }
    setWorking(false);
  };

  if (reached !== 'name' && reached !== 'done') return <Redirect href={stepScreens[reached]} />;

  return (
    <Step
      title="What should friends call you?"
      done={0.42}
      canGoBack={false}
      problem={problem}
      footer={<Button label="Continue" disabled={!isReady} working={working} onPress={save} />}>
      <View style={styles.fields}>
        <Field
          label="Name"
          value={name}
          onChangeText={setName}
          maxLength={NAME_MAX}
          autoFocus={name === ''}
          autoCapitalize="words"
          autoComplete="name"
          textContentType="name"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => usernameInput.current?.focus()}
        />
        <Field
          ref={usernameInput}
          label="Username"
          prefix="@"
          note={<UsernameNote isShort={username !== '' && !isLongEnough} answer={answer} />}
          value={username}
          onChangeText={(text) => {
            setProblem(null);
            setUsername(text.toLowerCase().replace(/[^a-z0-9_.]/g, '').slice(0, USERNAME.max));
          }}
          autoFocus={name !== ''}
          autoCapitalize="none"
          autoComplete="off"
          textContentType="none"
          spellCheck={false}
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={save}
        />
      </View>
    </Step>
  );
}

function UsernameNote({ isShort, answer }: { isShort: boolean; answer: Answer | null }) {
  if (isShort) {
    return (
      <Text type="footnote" color="ink3">
        {`${USERNAME.min} letters or more`}
      </Text>
    );
  }
  if (answer === 'free') {
    return (
      <View accessible accessibilityLabel="Available" accessibilityLiveRegion="polite" style={styles.free}>
        <Check size={12} color={colors.tide} weight="bold" />
        <Text type="footnote" color="tide">
          available
        </Text>
      </View>
    );
  }
  if (answer === 'taken') {
    return (
      <Text type="footnote" color="red" accessibilityLiveRegion="polite">
        taken
      </Text>
    );
  }
  return null;
}

const styles = StyleSheet.create({
  fields: {
    gap: space.s12,
    marginTop: space.s32,
  },
  free: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s4,
  },
});
