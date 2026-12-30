import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { screenMargin, space } from '@/constants/layout';
import { useEntry } from '@/hooks/use-entry';
import { signOut, updateAccount } from '@/lib/data/account';
import { getPastTrips, removePastTrip, undoPhotoImport } from '@/lib/data/globe';
import { forgetHome } from '@/lib/home';

// For testing, in development builds only: goes through sign-up again with an account that has
// finished it. Nothing in the app links here. Open strae://replay-sign-up from Safari.
//
// It is the real sign-up on the real account, so the answers given again replace the old ones.
export default function ReplaySignUpScreen() {
  const { account, settle } = useEntry();
  const { top, bottom } = useSafeAreaInsets();
  const [working, setWorking] = useState(false);
  const [isSure, setIsSure] = useState(false);
  const [isSureOfPhotos, setIsSureOfPhotos] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  if (!__DEV__) return <Redirect href="/" />;

  const run = async (job: () => Promise<void>) => {
    setWorking(true);
    setProblem(null);
    try {
      await job();
      router.replace('/');
    } catch (error) {
      console.warn('Sign-up could not be replayed', error);
      setProblem('That didn’t work. The reason is in the terminal.');
    }
    setWorking(false);
  };

  const replay = (accountId: string) => async () => {
    await forgetHome(accountId);
    settle(await updateAccount({ onboardingStep: 'home' }));
  };

  return (
    <ScrollView
      contentContainerStyle={[styles.content, { paddingTop: top + space.s40, paddingBottom: bottom + space.s24 }]}>
      <Text type="title1" accessibilityRole="header">
        Replay sign-up
      </Text>
      {account ? (
        <>
          <Text color="ink2">
            Starts again at “Where is home?” with your real account. Your name and username stay. Your homes, your
            answers and who can see your globe are replaced by what you pick this time.
          </Text>
          <Text color="ink2">
            Trips saved last time stay, so importing the same photos again adds them twice. To avoid that,
            remove them first.
          </Text>
          <Button label="Replay" disabled={working} onPress={() => void run(replay(account.id))} />
          <Button
            kind="secondary"
            label={isSureOfPhotos ? 'Yes, remove trips found in photos' : 'Remove trips found in photos, then replay'}
            disabled={working}
            onPress={() => {
              if (!isSureOfPhotos) {
                setIsSureOfPhotos(true);
                return;
              }
              void run(async () => {
                await undoPhotoImport();
                await replay(account.id)();
              });
            }}
          />
          {isSureOfPhotos && (
            <Text type="footnote" color="ink2">
              Trips you added by hand stay. This can’t be undone.
            </Text>
          )}
          <Button
            kind="secondary"
            label={isSure ? 'Yes, remove every past trip' : 'Remove my past trips, then replay'}
            disabled={working}
            onPress={() => {
              if (!isSure) {
                setIsSure(true);
                return;
              }
              void run(async () => {
                for (const { id } of await getPastTrips()) await removePastTrip(id);
                await replay(account.id)();
              });
            }}
          />
          {isSure && (
            <Text type="footnote" color="ink2">
              This also removes trips you added by hand, and it can’t be undone.
            </Text>
          )}
          <Button
            kind="text"
            label="Sign out, to see Welcome"
            disabled={working}
            onPress={() =>
              void run(async () => {
                await signOut();
                settle(null);
              })
            }
          />
        </>
      ) : (
        <>
          <Text color="ink2">You are signed out, so the app already opens on Welcome.</Text>
          <Button label="Open Welcome" onPress={() => router.replace('/')} />
        </>
      )}
      {problem && (
        <Text type="subhead" color="red" accessibilityRole="alert">
          {problem}
        </Text>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: space.s16,
    paddingHorizontal: screenMargin,
  },
});
