import { setTimeout as wait } from 'node:timers/promises';

import { MAX_TRIES, RETRY_WAIT_MS } from '../config.ts';
import { ServiceError } from './errors.ts';

/** Counts the retries of one stage, so a busy service and a bad answer share the same two. */
export class Tries {
  #retries = 0;
  readonly #log: (line: string) => void;
  readonly #waitMs: number;

  constructor(log: (line: string) => void, waitMs: number = RETRY_WAIT_MS) {
    this.#log = log;
    this.#waitMs = waitMs;
  }

  /** Takes one retry, or returns false if none is left. */
  take(): boolean {
    if (this.#retries >= MAX_TRIES - 1) return false;
    this.#retries += 1;
    return true;
  }

  /** Makes a call, and makes it again if the service was busy, until no retries are left. */
  async call<T>(make: () => Promise<T>): Promise<T> {
    for (;;) {
      try {
        return await make();
      } catch (error) {
        if (!(error instanceof ServiceError) || !error.canRetry || !this.take()) throw error;
        this.#log(`${error.message}. Trying again.`);
        await wait(this.#waitMs * 2 ** (this.#retries - 1));
      }
    }
  }
}
