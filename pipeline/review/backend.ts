// What the page can ask for. Every decision goes through review-clip, and everything is asked as the person
// signed in, with the publishable key. The secret key has no part in this.

import { type Project, ReviewError, Session } from './session.ts';

export type Reply = { status: number; body: object };

/** A live clip, as the page gets it. */
export type LiveClip = {
  id: string;
  source: 'strae-short' | 'user-upload' | 'creator-upload';
  caption: string;
  duration_seconds: number | null;
  published_at: string;
  shows_nightlife: boolean;
  city: { name: string; country: string } | null;
  uploader: { username: string } | null;
  places: { at_second: number; place: { name: string; kind: string; is_closed: boolean } | null }[];
};

const WAIT_MS = 30_000;
export const LIVE_AT_ONCE = 20;
// By name, because select * on clips fails for the app.
const LIVE_COLUMNS =
  'id,source,caption,duration_seconds,published_at,shows_nightlife,city:cities(name,country),uploader:people!clips_uploader_id_fkey(username),places:clip_places(at_second,place:places(name,kind,is_closed))';

export class Backend {
  readonly session: Session;
  private readonly project: Project;
  private isReviewer = false;

  constructor(project: Project) {
    this.project = project;
    this.session = new Session(project);
  }

  /** `path` is the last part of the page's request. Null when there is no such request. */
  async answer(path: string, body: Record<string, unknown>): Promise<Reply | null> {
    try {
      switch (path) {
        case 'state':
          return ok({ isSignedIn: this.session.isSignedIn });
        case 'code':
          await this.session.sendCode(textOf(body.email));
          return ok({ done: true });
        case 'sign-in':
          this.isReviewer = false;
          await this.session.signIn(textOf(body.email), textOf(body.code));
          // Any other problem shows when the queue is loaded, and the code has been used up by now.
          await this.checkReviewer().catch((error: unknown) => {
            if (!(error instanceof ReviewError) || error.message === 'not a reviewer') throw error;
          });
          return ok({ done: true });
        case 'sign-out':
          await this.signOut();
          return ok({ done: true });
        case 'review':
          return await this.review(body);
        case 'live':
          await this.checkReviewer();
          return await this.live(body.skip);
        case 'play':
          await this.checkReviewer();
          return await this.call('functions/v1/play-clip', { clipId: textOf(body.clipId) });
        default:
          return null;
      }
    } catch (error) {
      if (!(error instanceof ReviewError)) throw error;
      return { status: 400, body: { error: error.message } };
    }
  }

  async signOut(): Promise<void> {
    this.isReviewer = false;
    await this.session.signOut();
  }

  private async review(body: Record<string, unknown>): Promise<Reply> {
    const reply = await this.call('functions/v1/review-clip', body);
    if (reply.status === 403) {
      await this.signOut();
      throw new ReviewError('not a reviewer');
    }
    return reply;
  }

  /** review-clip decides who is one. The list of live clips is the app's own, so it has to be asked first. */
  private async checkReviewer(): Promise<void> {
    if (this.isReviewer) return;
    const { status } = await this.review({ action: 'list' });
    if (status !== 200) throw new ReviewError('failed');
    this.isReviewer = true;
  }

  private async live(skip: unknown): Promise<Reply> {
    const query = new URLSearchParams({
      select: LIVE_COLUMNS,
      status: 'eq.live',
      order: 'published_at.desc,id.desc',
      limit: String(LIVE_AT_ONCE),
      offset: String(Number.isSafeInteger(skip) && (skip as number) > 0 ? skip : 0),
    });
    const { status, body } = await this.call(`rest/v1/clips?${query}`);
    if (status !== 200) throw new ReviewError('failed');
    return ok({ clips: body });
  }

  private async call(path: string, body?: object): Promise<Reply> {
    const token = await this.session.token();
    const answer = await fetch(new URL(`/${path}`, this.project.address), {
      method: body ? 'POST' : 'GET',
      headers: { apikey: this.project.publishableKey, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(WAIT_MS),
    }).catch(() => null);
    if (!answer) throw new ReviewError('no answer');
    if (answer.status === 401) {
      await this.signOut();
      throw new ReviewError('signed out');
    }
    const read = (await answer.json().catch(() => null)) as object | null;
    // A gateway's own error has other fields, and nothing in it is for the page.
    if (!read || (!answer.ok && !('error' in read))) throw new ReviewError('failed');
    return { status: answer.status, body: read };
  }
}

const ok = (body: object): Reply => ({ status: 200, body });

function textOf(value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '') throw new ReviewError('bad request');
  return value.trim();
}
