import { useFonts } from 'expo-font';
import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { FloatingPostingBar } from '@/components/post/posting-bar';
import { FailedState } from '@/components/ui/states';
import { colors } from '@/constants/colors';
import { fontFiles } from '@/constants/fonts';
import { screenMargin } from '@/constants/layout';
import { EntryProvider, useEntry } from '@/hooks/use-entry';

SplashScreen.preventAutoHideAsync();

// A link into the app still has the tabs behind it to go back to.
export const unstable_settings = { anchor: '(tabs)' };

const theme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: colors.tide,
    background: colors.bg,
    card: colors.s1,
    text: colors.ink,
    border: colors.line,
    notification: colors.badge,
  },
};

export default function RootLayout() {
  return (
    <EntryProvider>
      <App />
    </EntryProvider>
  );
}

function App() {
  const { stage, retry } = useEntry();
  const [fontsLoaded, fontError] = useFonts(fontFiles);
  const ready = (fontsLoaded || !!fontError) && stage !== 'checking';

  useEffect(() => {
    if (fontError) console.error('Fonts did not load, using the system typeface', fontError);
    if (ready) SplashScreen.hideAsync();
  }, [fontError, ready]);

  // The splash screen stays up until the fonts are in and we know who this is, so text never changes
  // face on screen and nobody sees a screen that isn't theirs.
  if (!ready) return null;

  return (
    <GestureHandlerRootView style={styles.root}>
      <ThemeProvider value={theme}>
        <StatusBar style="light" />
        {stage === 'failed' ? (
          <View style={styles.failed}>
            <FailedState
              title="Strae didn’t open"
              message="Your account could not be reached. Nothing was lost."
              onRetry={retry}
            />
          </View>
        ) : (
          <Screens isIn={stage === 'in'} />
        )}
        <FloatingPostingBar />
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

/** A new screen is open to everyone until it is listed here. */
function Screens({ isIn }: { isIn: boolean }) {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Screen name="index" />
      <Stack.Protected guard={!isIn}>
        <Stack.Screen name="(onboarding)" />
      </Stack.Protected>
      <Stack.Protected guard={isIn}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="been/index" />
        <Stack.Screen name="cards/index" />
        <Stack.Screen name="city/[city]" />
        <Stack.Screen name="clip-test" />
        <Stack.Screen name="country/[country]" />
        <Stack.Screen name="creator/[creator]" />
        <Stack.Screen name="creator/[creator]/clips" />
        <Stack.Screen name="friends/index" />
        <Stack.Screen name="notifications/index" />
        <Stack.Screen name="place/[place]" />
        <Stack.Screen name="place/[place]/clips" />
        <Stack.Screen name="post" />
        <Stack.Screen name="profile/index" />
        <Stack.Screen name="settings/index" />
      </Stack.Protected>
    </Stack>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  failed: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: screenMargin,
  },
});
