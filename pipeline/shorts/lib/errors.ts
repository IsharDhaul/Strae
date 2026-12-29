// Errors with a message that is safe to show. An error from a service can hold the web address or
// headers of the request, and so a key. Those are never printed or kept, not even as a cause.

/** Something went wrong in a way the message fully explains. */
export class ShortsError extends Error {}

/** The topic itself doesn't work, so trying it again would only cost more. */
export class TopicDropped extends ShortsError {}

/** This clip's file can't be had, but another clip may do. */
export class ClipUnavailable extends ShortsError {}

/** A service's own limit is reached. Nothing was done, so nothing is charged, and trying again at once won't help. */
export class LimitReached extends ShortsError {}

/** A service did not answer properly. */
export class ServiceError extends ShortsError {
  /** Worth trying again: the service was busy or unreachable. */
  readonly canRetry: boolean;
  /** The service may still charge for it, for example when the answer was lost on the way. */
  readonly mayCost: boolean;

  constructor(service: string, status: number | undefined) {
    super(status === undefined ? `${service} could not be reached` : `${service} answered with error ${status}`);
    this.canRetry = status === undefined || status === 408 || status === 429 || status >= 500;
    // 503 and 529 mean the service was too busy to start.
    this.mayCost = status === undefined || (status >= 500 && status !== 503 && status !== 529);
  }
}

/** What to print for any error. Hiding the keys is a second safeguard, for errors we did not expect. */
export function printable(error: unknown, env: NodeJS.ProcessEnv): string {
  const text = error instanceof ShortsError ? error.message : `Unexpected problem: ${String(error)}`;
  return Object.entries(env)
    .filter(([name, value]) => /KEY|SECRET|TOKEN/.test(name) && value)
    .reduce((safe, [, value]) => safe.replaceAll(value!, '[hidden]'), text);
}
