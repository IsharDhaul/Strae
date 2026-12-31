import { impactAsync, ImpactFeedbackStyle, notificationAsync, NotificationFeedbackType } from 'expo-haptics';
import { Platform } from 'react-native';

/** A like, a tick or a vote button. */
export function lightTap() {
  if (Platform.OS !== 'web') void impactAsync(ImpactFeedbackStyle.Light);
}

/** A sheet landing. */
export function mediumTap() {
  if (Platform.OS !== 'web') void impactAsync(ImpactFeedbackStyle.Medium);
}

/** A vote starting. */
export function successTap() {
  if (Platform.OS !== 'web') void notificationAsync(NotificationFeedbackType.Success);
}

/** A vote that did not send. */
export function warningTap() {
  if (Platform.OS !== 'web') void notificationAsync(NotificationFeedbackType.Warning);
}
