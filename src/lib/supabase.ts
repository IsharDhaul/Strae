// The app's one connection to Supabase. Everything that reads or writes our data imports this.
// The key here is the publishable one, which anyone can read. The access rules on each table are
// what protect the data, so the secret key must never be used in src/.
import { createClient } from '@supabase/supabase-js';

import type { Database } from './database-types';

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
    // Nothing on the phone stores a sign-in yet, so it would be lost when the app closes. Sign-up
    // (B1) adds secure storage and turns this on.
    persistSession: false,
    // Only websites get a sign-in back through the page address.
    detectSessionInUrl: false,
  },
});
