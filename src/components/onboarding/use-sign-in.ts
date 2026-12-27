import { router } from 'expo-router';
import { useState } from 'react';

import { useEntry } from '@/hooks/use-entry';
import { completeSignup, getDocument } from '@/lib/data/account';
import type { Day, SignInResult } from '@/lib/shapes';

import { useDraft } from './draft';
import { problemWith } from './words';

/** Where someone goes once we know who they are: the app, the name step, or their birth date. */
export function useSignedIn() {
  const { settle } = useEntry();
  const { change } = useDraft();

  return (result: SignInResult, { name, replace = false }: { name?: string; replace?: boolean } = {}) => {
    if (result.kind === 'signed-in') {
      settle(result.account);
      return;
    }
    change({ suggestedName: name || result.suggestedName || '' });
    if (replace) router.replace('/birth-date');
    else router.push('/birth-date');
  };
}

/** Makes the account, or stops someone who is too young. The server decides which. */
export function useCompleteSignup() {
  const { settle } = useEntry();
  const { clear } = useDraft();
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const complete = async (birthDate: Day) => {
    setWorking(true);
    setProblem(null);
    try {
      const { version } = await getDocument('terms');
      const result = await completeSignup(birthDate, version);
      if (result.kind === 'created') {
        settle(result.account);
      } else {
        // Every screen that still holds something they typed goes, and then what they entered. In
        // this order, because 1.7 leads to Welcome as soon as it has no birth date.
        if (router.canDismiss()) router.dismissAll();
        router.replace('/not-available');
        clear();
      }
    } catch (error) {
      setProblem(problemWith(error, 'That didn’t save. Try again.'));
    }
    setWorking(false);
  };

  return { complete, working, problem };
}
