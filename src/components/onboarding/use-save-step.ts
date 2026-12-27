import { useState } from 'react';

import { useEntry } from '@/hooks/use-entry';
import { updateAccount } from '@/lib/data/account';
import type { AccountChanges } from '@/lib/shapes';

import { problemWith, reasonOf } from './words';

/** Saves an answer along with how far they got, so closing the app loses nothing (R31). */
export function useSaveStep() {
  const { settle } = useEntry();
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const save = async (changes: AccountChanges, next: () => void, before?: () => Promise<void>) => {
    if (working) return;
    setWorking(true);
    setProblem(null);
    try {
      await before?.();
      settle(await updateAccount(changes));
      next();
    } catch (error) {
      if (reasonOf(error) === 'signed-out') settle(null);
      else setProblem(problemWith(error, 'That didn’t save. Try again.'));
    }
    setWorking(false);
  };

  return { save, working, problem };
}
