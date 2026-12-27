// Whether this iPhone may show our notifications (8.1, 8.2 and 9.11). The phone itself remembers the
// answer, so nobody is asked twice.

import {
  getExpoPushTokenAsync,
  getPermissionsAsync,
  IosAuthorizationStatus,
  requestPermissionsAsync,
  type NotificationPermissionsStatus,
} from 'expo-notifications';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { savePushToken } from '@/lib/data/notifications';

export type NotificationChoice = 'not-asked' | 'on' | 'off';

function toChoice({ granted, canAskAgain, status, ios }: NotificationPermissionsStatus): NotificationChoice {
  // Quiet delivery still counts as on.
  if (granted || ios?.status === IosAuthorizationStatus.PROVISIONAL) return 'on';
  return status === 'undetermined' && canAskAgain ? 'not-asked' : 'off';
}

/** Tells our server where to reach this phone. Pushes themselves are B8, so a failure only gets logged. */
async function registerPhone() {
  if (Platform.OS === 'web') return;
  try {
    await savePushToken((await getExpoPushTokenAsync()).data);
  } catch (error) {
    console.warn('This phone was not registered for notifications', error);
  }
}

/** `saves` is false on a sample trip, which has no account to save a phone for. */
export function useNotifications(saves: boolean) {
  const [choice, setChoice] = useState<NotificationChoice | null>(null);

  useEffect(() => {
    let isCurrent = true;
    const check = () => {
      getPermissionsAsync().then(
        (permissions) => {
          if (isCurrent) setChoice(toChoice(permissions));
        },
        (error: unknown) => console.error(error),
      );
    };
    check();
    // They may be back from Settings.
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => {
      isCurrent = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    // Each time, because the address can change. Listening for that would loop: asking for it is what
    // sends the event.
    if (choice === 'on' && saves) void registerPhone();
  }, [choice, saves]);

  const ask = useCallback(async () => {
    try {
      setChoice(
        toChoice(await requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true, allowBadge: true } })),
      );
    } catch (error) {
      console.error(error);
    }
  }, []);

  return { choice, ask };
}
