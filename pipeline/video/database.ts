// How the commands in this package reach the database. The secret key skips every access rule, so the
// real project always has to be asked for by name.

import { ShortsError } from '../shorts/lib/errors.ts';
import { readSetting } from '../shorts/lib/settings.ts';

const DATABASE_WAIT_MS = 20_000;

/** The project in .env. The real one needs --real, so nobody reaches it by mistake. */
export function projectAddress(env: NodeJS.ProcessEnv, isReal: boolean): URL {
  const address = URL.parse(readSetting(env, 'EXPO_PUBLIC_SUPABASE_URL'));
  if (!address || !/^https?:$/.test(address.protocol)) {
    throw new ShortsError('EXPO_PUBLIC_SUPABASE_URL in .env has to be a web address. For the private database that is http://127.0.0.1:54321, not the one starting with postgresql.');
  }
  const isLocal = ['127.0.0.1', 'localhost', '[::1]'].includes(address.hostname);
  if (!isLocal && !isReal) throw new ShortsError('.env does not point to a database on this computer. Nothing was done. The real one needs --real.');
  if (isLocal && isReal) throw new ShortsError('.env points to a database on this computer, so leave out --real.');
  return address;
}

export function connect(env: NodeJS.ProcessEnv, isReal: boolean) {
  const address = projectAddress(env, isReal);
  const secretKey = readSetting(env, 'SUPABASE_SECRET_KEY');

  async function ask(what: string, method: string, path: string, body?: object): Promise<Response> {
    const answer = await fetch(new URL(`/rest/v1/${path}`, address), {
      method,
      headers: { apikey: secretKey, 'Content-Type': 'application/json', Prefer: 'return=representation' },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(DATABASE_WAIT_MS),
    }).catch(() => null);
    if (!answer) throw new ShortsError(`Could not ${what}: the database can't be reached.`);
    if (answer.ok || answer.status === 409) return answer;
    throw new ShortsError(`Could not ${what}: ${await codeOf(answer)}`);
  }
  async function rows<T>(what: string, method: string, path: string, body?: object): Promise<T[]> {
    const answer = await ask(what, method, path, body);
    if (!answer.ok) throw new ShortsError(`Could not ${what}: ${await codeOf(answer)}`);
    return (await answer.json()) as T[];
  }

  return { ask, rows };
}

/** Only the code, because the rest of the answer can repeat what we sent. */
export async function codeOf(answer: Response): Promise<string> {
  const body = (await answer.json().catch(() => null)) as { code?: string } | null;
  return body?.code ?? `error ${answer.status}`;
}
