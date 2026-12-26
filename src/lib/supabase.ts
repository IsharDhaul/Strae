// The app's one connection to Supabase. Everything that reads or writes our data imports this.
// The key here is the publishable one, which anyone can read. The access rules on each table are
// what protect the data, so the secret key must never be used in src/.
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import type { Database } from './database-types';
import { sessionStorage } from './session-storage';

// Expo swaps these two names for their values when it bundles the app, and only when they are
// written out in full like this.
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!url || !publishableKey) {
  throw new Error(
    'Supabase is not set up. Fill in EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env, then restart the dev server.',
  );
}

export const supabase = createClient<Database>(url, publishableKey, {
  auth: {
    // A phone keeps the sign-in in its secure storage. A browser has none, so there Supabase uses
    // its own default, the browser's local storage.
    storage: Platform.OS === 'web' ? undefined : sessionStorage,
    persistSession: true,
    // Only websites get a sign-in back through the page address.
    detectSessionInUrl: false,
  },
});

// A sign-in is renewed about every hour. Phones pause timers when the app is in the background, so
// renewing stops there and starts again when someone comes back.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      void supabase.auth.startAutoRefresh();
    } else {
      void supabase.auth.stopAutoRefresh();
    }
  });
}
