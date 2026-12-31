// The reviewer's login. It lives in this process only: never on disk, never on the page, and never in a log.

export type Project = { address: URL; publishableKey: string };
type Login = { access: string; refresh: string; endsAt: number };

/** What went wrong, as a short code. The page has the words for each one (page/rules.ts). */
export class ReviewError extends Error {}

const WAIT_MS = 20_000;
/** Renewed this long before it ends, so it can't end on the way. */
const EARLY_MS = 60_000;

export class Session {
  private login: Login | null = null;
  private renewing: Promise<void> | null = null;
  private readonly project: Project;

  constructor(project: Project) {
    this.project = project;
  }

  get isSignedIn(): boolean {
    return this.login !== null;
  }

  async sendCode(email: string): Promise<void> {
    // The app makes an account for an email it doesn't know. A reviewer already has one.
    const answer = await this.ask('otp', { email, create_user: false });
    if (answer.ok) return;
    if (answer.status === 429) throw new ReviewError('too many codes');
    throw new ReviewError(answer.status < 500 ? 'no account' : 'failed');
  }

  async signIn(email: string, code: string): Promise<void> {
    const answer = await this.ask('verify', { type: 'email', email, token: code });
    if (!answer.ok) throw new ReviewError(answer.status === 429 ? 'too many codes' : answer.status < 500 ? 'wrong code' : 'failed');
    const old = this.login;
    this.login = await readLogin(answer);
    if (old) await this.end(old);
  }

  /** The login to send along with a request, renewed when it is about to end. */
  async token(): Promise<string> {
    if (this.login && this.login.endsAt - Date.now() < EARLY_MS) {
      // Two requests at once share one renewal, because each refresh token works once.
      this.renewing ??= this.renew(this.login).finally(() => (this.renewing = null));
      await this.renewing;
    }
    if (!this.login) throw new ReviewError('signed out');
    return this.login.access;
  }

  async signOut(): Promise<void> {
    const login = this.login;
    this.login = null;
    if (login) await this.end(login);
  }

  /** Without scope=local, Supabase ends every login of this person, also the one in the app on their phone. */
  private async end(login: Login): Promise<void> {
    // If this fails, the login is still forgotten here, and nobody else has it.
    await this.ask('logout?scope=local', undefined, login.access).catch(() => null);
  }

  private async renew(login: Login): Promise<void> {
    const answer = await this.ask('token?grant_type=refresh_token', { refresh_token: login.refresh });
    if (!answer.ok && answer.status >= 500) throw new ReviewError('failed');
    const next = answer.ok ? await readLogin(answer) : null;
    if (this.login === login) this.login = next;
    // Someone signed out while this was on its way.
    else if (next) await this.end(next);
  }

  private async ask(path: string, body?: object, access?: string): Promise<Response> {
    const { address, publishableKey } = this.project;
    try {
      return await fetch(new URL(`/auth/v1/${path}`, address), {
        method: 'POST',
        headers: {
          apikey: publishableKey,
          'Content-Type': 'application/json',
          ...(access && { Authorization: `Bearer ${access}` }),
        },
        body: body && JSON.stringify(body),
        signal: AbortSignal.timeout(WAIT_MS),
      });
    } catch {
      // The error itself can hold what was sent.
      throw new ReviewError('no answer');
    }
  }
}

async function readLogin(answer: Response): Promise<Login> {
  const body = (await answer.json().catch(() => null)) as { access_token?: unknown; refresh_token?: unknown; expires_in?: unknown } | null;
  if (typeof body?.access_token !== 'string' || typeof body.refresh_token !== 'string' || typeof body.expires_in !== 'number') {
    throw new ReviewError('failed');
  }
  return { access: body.access_token, refresh: body.refresh_token, endsAt: Date.now() + body.expires_in * 1000 };
}
