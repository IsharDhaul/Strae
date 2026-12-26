// Decides whether someone may post, and says why not. The server checks again when a clip arrives.

import { router, useFocusEffect } from 'expo-router';
import { openBrowserAsync } from 'expo-web-browser';
import { useCallback, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { EmptyState, FailedState, LoadingShape, LoadingState } from '@/components/ui/states';
import { Text } from '@/components/ui/text';
import { BackButton, TopBar } from '@/components/ui/top-bar';
import { colors } from '@/constants/colors';
import { radius, screenMargin, size, space } from '@/constants/layout';
import { acceptDocument, getAccount, getDocument } from '@/lib/data/account';
import { DataError, type Account } from '@/lib/shapes';

type Lock = NonNullable<Account['postingLockedBy']> | 'signed-out';
type Answer = { kind: 'loading' } | { kind: 'failed'; offline: boolean } | { kind: 'open' } | { kind: 'locked'; lock: Lock };

export function PostingGate({ children }: { children: ReactNode }) {
  const [answer, setAnswer] = useState<Answer>({ kind: 'loading' });

  const check = useCallback(async () => {
    try {
      const account = await getAccount();
      const lock = account ? account.postingLockedBy : 'signed-out';
      setAnswer(lock ? { kind: 'locked', lock } : { kind: 'open' });
    } catch (error) {
      console.warn('The account could not be checked', error);
      const offline = error instanceof DataError && error.reason === 'offline';
      // Someone halfway through a clip keeps it when a later check can't get through.
      setAnswer((old) => (old.kind === 'open' ? old : { kind: 'failed', offline }));
    }
  }, []);

  // Again on every return, so a number confirmed in Settings opens this straight away.
  useFocusEffect(
    useCallback(() => {
      void check();
    }, [check]),
  );

  if (answer.kind === 'open') return children;
  return (
    <View style={styles.screen}>
      <TopBar left={<BackButton />} />
      {(answer.kind === 'loading' || answer.kind === 'failed') && <View style={styles.above} />}
      {answer.kind === 'loading' && (
        <View style={styles.content}>
          <LoadingState>
            <View style={styles.shapes}>
              <LoadingShape width="60%" height={space.s32} />
              <LoadingShape width="100%" height={space.s40} />
              <LoadingShape width="100%" height={size.button.large} radius={radius.capsule} />
            </View>
          </LoadingState>
        </View>
      )}
      {answer.kind === 'failed' && (
        <View style={styles.content}>
          <FailedState
            title="Posting didn’t open"
            message={
              answer.offline
                ? 'There is no connection. Nothing was lost.'
                : 'Your account could not be checked. Nothing was lost.'
            }
            onRetry={() => {
              setAnswer({ kind: 'loading' });
              void check();
            }}
          />
        </View>
      )}
      {answer.kind === 'locked' && <Locked lock={answer.lock} onOpened={check} />}
    </View>
  );
}

function Locked({ lock, onOpened }: { lock: Lock; onOpened: () => Promise<void> }) {
  switch (lock) {
    case 'signed-out':
      return (
        <EmptyState
          title="Sign in to post a clip"
          message="Every clip belongs to an account, so posting needs one."
          action={{ label: 'Sign in', onPress: () => router.push('/welcome') }}
        />
      );
    case 'under-18':
      return (
        <EmptyState
          title="Opens when you turn 18"
          message="Posting is off for 16 and 17. You can still make story cards."
          action={{ label: 'Make a story card', onPress: () => router.push('/cards') }}
        />
      );
    case 'no-verified-phone':
      return (
        <EmptyState
          title="Confirm your phone number"
          message="Posting opens once you confirm a US phone number."
          action={{ label: 'Open Strae settings', onPress: () => router.push('/settings') }}
        />
      );
    case 'terms-not-accepted':
      return <UploadTerms onAccepted={onOpened} />;
    case 'strikes':
      return (
        <EmptyState
          title="Posting is closed"
          message="Clips from this account broke the rules more than once."
        />
      );
  }
}

function UploadTerms({ onAccepted }: { onAccepted: () => Promise<void> }) {
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const read = async () => {
    try {
      await openBrowserAsync((await getDocument('upload-terms')).url);
    } catch (error) {
      console.warn('The upload terms did not open', error);
      setProblem('The terms didn’t open. Try again.');
    }
  };

  const accept = async () => {
    setWorking(true);
    setProblem(null);
    try {
      await acceptDocument('upload-terms', (await getDocument('upload-terms')).version);
      await onAccepted();
    } catch (error) {
      console.warn('Accepting the upload terms was not saved', error);
      setProblem('That didn’t save, so posting is still locked. Try again.');
    }
    setWorking(false);
  };

  return (
    <>
      <View style={styles.above} />
      <View style={styles.content}>
        <Text type="title1" accessibilityRole="header">
          Accept the upload terms
        </Text>
        <Text color="ink2" style={styles.message}>
          Posting opens once you accept them. They say what you can post and what Strae may do with it.
        </Text>
        {problem !== null && (
          <Text type="subhead" color="red" accessibilityRole="alert" style={styles.message}>
            {problem}
          </Text>
        )}
        <View style={styles.actions}>
          <Button label="Accept the terms" working={working} onPress={accept} />
          <Button kind="secondary" label="Read the terms" onPress={read} />
        </View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  // The same place EmptyState puts its words.
  above: {
    flex: 1,
  },
  content: {
    flex: 3,
    paddingHorizontal: screenMargin,
  },
  shapes: {
    gap: space.s12,
  },
  message: {
    marginTop: space.s12,
  },
  actions: {
    marginTop: space.s20,
    gap: size.stackGap,
  },
});
