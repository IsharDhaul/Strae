import { setTimeout as wait } from 'node:timers/promises';

import { MAX_TRIES, RETRY_WAIT_MS } from '../config.ts';
import { ServiceError } from './errors.ts';

/** Counts every call one stage makes, so a busy service and a bad answer share the same two retries. */
export class Tries {
  #used = 0;
  readonly #log: (line: string) => void;
  readonly #waitMs: number;

  constructor(log: (line: string) => void, waitMs: number = RETRY_WAIT_MS) {
    this.#log = log;
    this.#waitMs = waitMs;
  }

  get left(): number {
    return MAX_TRIES - this.#used;
  }

  /** Makes a call, and makes it again if the service was busy, until no tries are left. */
  async call<T>(make: () => Promise<T>): Promise<T> {
    for (;;) {
      this.#used += 1;
      try {
        return await make();
      } catch (error) {
        if (!(error instanceof ServiceError) || !error.canRetry || this.left <= 0) throw error;
        this.#log(`${error.message}. Trying again.`);
        await wait(this.#waitMs * 2 ** (this.#used - 1));
      }
    }
  }
}
