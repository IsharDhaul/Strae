import { closeSync, existsSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';

import { ShortsError } from './errors.ts';

export function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8'));
}

/**
 * Written under another name first, so a run that is stopped halfway never leaves a broken file. The
 * name is this run's own, so two runs that save the same file don't take each other's away.
 */
export function saveJson(path: string, value: unknown): void {
  const unfinished = `${path}.${process.pid}.tmp`;
  writeFileSync(unfinished, JSON.stringify(value, null, 2) + '\n');
  renameSync(unfinished, path);
}

/**
 * Lets one run at a time read and change a file that several share. `work` can't wait for anything,
 * so a lock is only held for a moment. One that stays was left by a run that was stopped right then.
 */
export async function withLock<T>(path: string, work: () => T, giveUpMs = 5000): Promise<T> {
  const lock = `${path}.lock`;
  const giveUpAt = Date.now() + giveUpMs;
  while (!takeLock(lock)) {
    if (Date.now() > giveUpAt) throw new ShortsError(`Another short seems to be using ${path}. If none is running, delete ${lock} and carry on with --resume.`);
    await wait(20);
  }
  try {
    return work();
  } finally {
    rmSync(lock, { force: true });
  }
}

function takeLock(lock: string): boolean {
  try {
    closeSync(openSync(lock, 'wx'));
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') return false;
    throw error;
  }
}

export function fileExists(path: string): boolean {
  return existsSync(path);
}
