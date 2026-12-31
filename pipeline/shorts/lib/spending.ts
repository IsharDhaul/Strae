// Keeps one short under its spending cap. A call's highest possible cost is saved before the call
// is made, and replaced by the real cost afterwards. If the run stops in between, the high cost
// stays, so a later --resume can never forget money that may have been spent.

import { LimitReached, ServiceError, ShortsError } from './errors.ts';
import { fileExists, readJson, saveJson } from './files.ts';

type Payment = { what: string; usd: number; isEstimate: boolean };

export class Spending {
  readonly #file: string;
  readonly #cap: number;
  readonly #payments: Payment[];

  constructor(file: string, cap: number) {
    this.#file = file;
    this.#cap = cap;
    this.#payments = fileExists(file) ? readJson<Payment[]>(file) : [];
  }

  get total(): number {
    return this.#payments.reduce((sum, payment) => sum + payment.usd, 0);
  }

  /** Makes a paid call, or refuses if its highest possible cost would pass the cap. */
  async pay<T>(what: string, highestUsd: number, call: () => Promise<{ answer: T; usd: number }>): Promise<T> {
    if (this.total + highestUsd > this.#cap) {
      throw new ShortsError(
        `Stopped at the spending cap. This short has used $${this.total.toFixed(4)} of $${this.#cap.toFixed(2)}, ` +
          `and the next call (${what}) could cost up to $${highestUsd.toFixed(4)}.`,
      );
    }
    const payment: Payment = { what, usd: highestUsd, isEstimate: true };
    this.#payments.push(payment);
    saveJson(this.#file, this.#payments);
    try {
      const { answer, usd } = await call();
      payment.usd = usd;
      payment.isEstimate = false;
      return answer;
    } catch (error) {
      const isFree = error instanceof LimitReached || (error instanceof ServiceError && !error.mayCost);
      if (isFree) this.#payments.splice(this.#payments.indexOf(payment), 1);
      throw error;
    } finally {
      saveJson(this.#file, this.#payments);
    }
  }
}
