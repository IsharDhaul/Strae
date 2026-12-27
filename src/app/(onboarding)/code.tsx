import { Redirect } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, StyleSheet, TextInput, View } from 'react-native';

import { useDraft } from '@/components/onboarding/draft';
import { code as cells, RESEND_SECONDS } from '@/components/onboarding/sizes';
import { Step } from '@/components/onboarding/step';
import { useSignedIn } from '@/components/onboarding/use-sign-in';
import { problemWith, reasonOf, sentTo } from '@/components/onboarding/words';
import { PressScale } from '@/components/ui/press-scale';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { size, space } from '@/constants/layout';
import { sendCode, signInWithCode } from '@/lib/data/account';

/** 1.4, for a number or an email. The sixth digit sends it, so there is no button. */
export default function CodeScreen() {
  const { draft, change } = useDraft();
  const { address, sentAt } = draft;
  const signedIn = useSignedIn();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [digits, setDigits] = useState('');
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const wait = useSecondsUntil(sentAt + RESEND_SECONDS * 1000);

  // Nothing was sent anywhere, such as after reloading this screen in a browser.
  if (!address) return <Redirect href="/welcome" />;

  const enter = async (text: string) => {
    if (working) return;
    const next = text.replace(/\D/g, '').slice(0, cells.length);
    setDigits(next);
    setProblem(null);
    if (next.length < cells.length) return;

    setWorking(true);
    try {
      signedIn(await signInWithCode(address, next), { replace: true });
    } catch (error) {
      setDigits('');
      setProblem(
        reasonOf(error) === 'expired'
          ? 'That code didn’t work. Check it, or send a new one.'
          : problemWith(error, 'The code could not be checked. Enter it again.'),
      );
    }
    setWorking(false);
  };

  const sendAgain = async () => {
    setWorking(true);
    setProblem(null);
    try {
      await sendCode(address);
      setDigits('');
      change({ sentAt: Date.now() });
    } catch (error) {
      setProblem(problemWith(error, 'The code was not sent. Try again.'));
    }
    setWorking(false);
    input.current?.focus();
  };

  return (
    <Step title="Enter the code" message={`Sent to ${sentTo(address)}.`} done={0.18}>
      <View style={styles.code}>
        <View style={styles.cells} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {Array.from({ length: cells.length }, (_, index) => (
            <View
              key={index}
              style={[
                styles.cell,
                index < digits.length && styles.filled,
                index === digits.length && styles.active,
              ]}>
              <Text type="number" maxFontSizeMultiplier={1.4}>
                {digits[index] ?? ''}
              </Text>
            </View>
          ))}
        </View>
        {/* One see-through field over all six, so iOS can fill the whole code and paste works. */}
        <TextInput
          ref={input}
          accessibilityLabel="Six-digit code"
          autoFocus
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          keyboardType="number-pad"
          keyboardAppearance="dark"
          caretHidden
          selectionColor="transparent"
          value={digits}
          onChangeText={enter}
          style={styles.input}
        />
      </View>
      <View style={styles.again}>
        {working ? (
          <ActivityIndicator color={colors.ink3} />
        ) : wait > 0 ? (
          <Text type="footnote" color="ink3">
            {`Send again in 0:${String(wait).padStart(2, '0')}`}
          </Text>
        ) : (
          <PressScale accessibilityLabel="Send again" onPress={sendAgain} style={styles.againButton}>
            <Text type="footnoteStrong">Send again</Text>
          </PressScale>
        )}
      </View>
      {problem !== null && (
        <Text type="subhead" color="red" accessibilityRole="alert">
          {problem}
        </Text>
      )}
    </Step>
  );
}

function useSecondsUntil(moment: number): number {
  const [now, setNow] = useState(() => Date.now());
  const left = Math.max(0, Math.ceil((moment - now) / 1000));
  const isWaiting = left > 0;

  useEffect(() => {
    if (!isWaiting) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [isWaiting, moment]);

  // `now` stops once the wait is over, so a new wait can look longer than it is for a moment.
  return Math.min(left, RESEND_SECONDS - 1);
}

const styles = StyleSheet.create({
  code: {
    marginTop: space.s24,
  },
  cells: {
    flexDirection: 'row',
    gap: cells.gap,
  },
  cell: {
    flex: 1,
    minHeight: cells.height,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: cells.line,
    borderColor: colors.s3,
  },
  filled: {
    borderColor: colors.ink,
  },
  active: {
    borderColor: colors.tide,
  },
  input: {
    ...StyleSheet.absoluteFill,
    color: 'transparent',
    // Keeps a browser from drawing its own frame.
    outlineStyle: 'solid',
    outlineWidth: 0,
  },
  again: {
    minHeight: size.touch,
    marginTop: space.s4,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  againButton: {
    minHeight: size.touch,
    justifyContent: 'center',
  },
});
