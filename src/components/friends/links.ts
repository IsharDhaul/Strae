import type { Href } from 'expo-router';

/**
 * Friends, Find friends and a friend's page are one route, told apart by what the address carries:
 * nothing, `view=find` or `person=<their ID>`. The route is already on the list of screens that need
 * an account, so all three stay behind sign-in. `sample` keeps a made-up visit made up.
 */
export function friendsHref(where: { view?: 'find'; person?: string }, sample: string | null): Href {
  return { pathname: '/friends', params: { ...where, ...(sample !== null && { sample }) } };
}

/** The person's ID in `strae://person/…`, the link Find friends shares, or null for any other link. */
export const personIdIn = (link: string): string | null =>
  /(?:^|\/\/|\/)person\/([\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})\/?(?:[?#].*)?$/i.exec(link)?.[1] ?? null;
