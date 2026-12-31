// Where someone belongs when the app opens: Welcome, the rest of sign-up, or the app itself.
// The answer comes from the server. The phone also remembers that sign-up was finished, so someone
// with no connection still opens on Home instead of waiting. It remembers only that, not who.

import * as SecureStore from 'expo-secure-store';
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';

import { getAccount } from '@/lib/data/account';
import { DataError, type Account } from '@/lib/shapes';
import { supabase } from '@/lib/supabase';

/** `signing-up` is someone with an account who has steps left. `in` is everyone past them. */
type Stage = 'checking' | 'failed' | 'signed-out' | 'signing-up' | 'in';

type Entry = {
  stage: Stage;
  /** The account as last read. Null while signed out, or when it could not be read yet */
  account: Account | null;
  /** After signing in, signing up or saving a step. Leaves sign-up once every step is done */
  settle: (account: Account | null) => void;
  /** Reads the account again. Keeps what it had if that fails */
  refresh: () => Promise<void>;
  retry: () => void;
};

const FINISHED_KEY = 'strae.finished-sign-up';
/** How long the splash screen waits for the server. */
const PATIENCE_MS = 4000;

const EntryContext = createContext<Entry | null>(null);

export function useEntry(): Entry {
  const entry = use(EntryContext);
  if (!entry) throw new Error('useEntry needs EntryProvider above it');
  return entry;
}

export function EntryProvider({ children }: { children: ReactNode }) {
  const [stage, setStage] = useState<Stage>('checking');
  const [account, setAccount] = useState<Account | null>(null);
  // Goes up with every answer, so a slow check never undoes a newer one.
  const turn = useRef(0);

  const settle = useCallback((next: Account | null) => {
    turn.current += 1;
    const nextStage = stageOf(next);
    setAccount(next);
    setStage(nextStage);
    void rememberFinished(nextStage === 'in');
  }, []);

  const check = useCallback(() => {
    const mine = ++turn.current;
    const isCurrent = () => mine === turn.current;

    void hasFinished().then(async (finished) => {
      const giveUp = () => {
        if (isCurrent()) setStage(finished ? 'in' : 'failed');
      };
      // An answer that comes later still counts.
      const timer = setTimeout(giveUp, PATIENCE_MS);
      try {
        const next = await getAccount();
        if (isCurrent()) settle(next);
      } catch (error) {
        if (error instanceof DataError && error.reason === 'signed-out') {
          if (isCurrent()) settle(null);
        } else {
          console.warn('The account could not be read', error);
          giveUp();
        }
      }
      clearTimeout(timer);
    });
  }, [settle]);

  const refresh = useCallback(async () => {
    const mine = turn.current;
    try {
      const next = await getAccount();
      if (mine === turn.current) settle(next);
    } catch (error) {
      console.warn('The account could not be read again', error);
    }
  }, [settle]);

  const retry = useCallback(() => {
    setStage('checking');
    check();
  }, [check]);

  useEffect(() => {
    check();
  }, [check]);

  // Signing out, or a sign-in the server has ended, leads back to Welcome. During sign-up it changes
  // nothing, because the screen for people who are too young signs them out and has to stay.
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event !== 'SIGNED_OUT') return;
      void rememberFinished(false);
      setAccount(null);
      setStage((now) => (now === 'in' ? 'signed-out' : now));
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const entry = useMemo(
    () => ({ stage, account, settle, refresh, retry }),
    [stage, account, settle, refresh, retry],
  );
  return <EntryContext value={entry}>{children}</EntryContext>;
}

function stageOf(account: Account | null): Stage {
  if (!account) return 'signed-out';
  return account.onboardingStep === 'done' ? 'in' : 'signing-up';
}

async function hasFinished(): Promise<boolean> {
  try {
    if (Platform.OS === 'web') return localStorage.getItem(FINISHED_KEY) !== null;
    return (await SecureStore.getItemAsync(FINISHED_KEY)) !== null;
  } catch (error) {
    console.warn('Could not read whether sign-up was finished', error);
    return false;
  }
}

async function rememberFinished(finished: boolean): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      if (finished) localStorage.setItem(FINISHED_KEY, 'yes');
      else localStorage.removeItem(FINISHED_KEY);
    } else if (finished) {
      await SecureStore.setItemAsync(FINISHED_KEY, 'yes', {
        keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
      });
    } else {
      await SecureStore.deleteItemAsync(FINISHED_KEY);
    }
  } catch (error) {
    // Only costs a wait the next time the app opens with no connection.
    console.warn('Could not remember whether sign-up was finished', error);
  }
}
