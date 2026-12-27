import { Alert, Platform } from 'react-native';

type Question = { title: string; message: string; /** The red button */ action: string; onConfirm: () => void };

/** The phone's own alert, for the last tap before something that can't be taken back. */
export function confirm({ title, message, action, onConfirm }: Question): void {
  if (Platform.OS === 'web') {
    // React Native has no alert in a browser, where we only check screens.
    if (window.confirm(`${title}\n\n${message}`)) onConfirm();
    return;
  }
  Alert.alert(
    title,
    message,
    [
      { text: 'Cancel', style: 'cancel' },
      { text: action, style: 'destructive', onPress: onConfirm },
    ],
    { userInterfaceStyle: 'dark' },
  );
}
