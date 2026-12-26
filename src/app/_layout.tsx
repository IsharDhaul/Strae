import { useFonts } from 'expo-font';
import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { FloatingPostingBar } from '@/components/post/posting-bar';
import { colors } from '@/constants/colors';
import { fontFiles } from '@/constants/fonts';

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
  const [fontsLoaded, fontError] = useFonts(fontFiles);
  const ready = fontsLoaded || !!fontError;

  useEffect(() => {
    if (fontError) console.error('Fonts did not load, using the system typeface', fontError);
    if (ready) SplashScreen.hideAsync();
  }, [fontError, ready]);

  // The splash screen stays up until the fonts are in, so text never changes face on screen.
  if (!ready) return null;

  return (
    <GestureHandlerRootView style={styles.root}>
      <ThemeProvider value={theme}>
        <StatusBar style="light" />
        <Stack
          screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}
        />
        <FloatingPostingBar />
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
  },
});
