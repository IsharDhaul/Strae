// First plan: what is shared (4.15). The phone's own alert, asked until the answer is yes. A yes is
// kept on the account, with its proof, and nothing is sent anywhere from here.

import { Alert, Platform } from 'react-native';

import { acceptDocument, getAccount, getDocument, updateAccount } from '@/lib/data/account';

const TITLE = 'Let Strae plan with your likes?';
const MESSAGE =
  'To build a plan, Strae sends the places you saved and liked for this trip, your dates and your travel style to its planning service. Nothing else, and never your photos or location.';

/** True when Strae may plan for this person, asking first if they haven't said yes. */
export async function askToPlan(): Promise<boolean> {
  if ((await getAccount())?.allowsAiPlanning) return true;
  if (!(await ask())) return false;
  const { version } = await getDocument('ai-planning');
  // The proof first, so the setting is never on without it.
  await acceptDocument('ai-planning', version);
  await updateAccount({ allowsAiPlanning: true });
  return true;
}

function ask(): Promise<boolean> {
  // React Native has no alert in a browser, where we only check screens.
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(`${TITLE}\n\n${MESSAGE}`));
  return new Promise((resolve) => {
    Alert.alert(
      TITLE,
      MESSAGE,
      [
        { text: 'Allow for my trips', isPreferred: true, onPress: () => resolve(true) },
        { text: 'Not now', style: 'cancel', onPress: () => resolve(false) },
      ],
      { userInterfaceStyle: 'dark' },
    );
  });
}
