// Links that open the app, before the router sees them. An invite has no screen of its own: it is
// kept, and Home shows it as a card once the person is signed in. A friend's link opens their page,
// which is part of Friends.

import { personIdIn } from '@/components/friends/links';
import { inviteTokenIn, keepInvite } from '@/lib/pending-invite';

export async function redirectSystemPath({ path }: { path: string; initial: boolean }): Promise<string> {
  const personId = personIdIn(path);
  if (personId !== null) return `/friends?person=${personId}`;
  const token = inviteTokenIn(path);
  if (token === null) return path;
  try {
    await keepInvite(token);
  } catch (error) {
    console.warn('The invite could not be kept', error);
  }
  return '/';
}
