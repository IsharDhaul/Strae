// Links that open the app, before the router sees them. An invite has no screen of its own: it is
// kept, and Home shows it as a card once the person is signed in.

import { inviteTokenIn, keepInvite } from '@/lib/pending-invite';

export async function redirectSystemPath({ path }: { path: string; initial: boolean }): Promise<string> {
  const token = inviteTokenIn(path);
  if (token === null) return path;
  try {
    await keepInvite(token);
  } catch (error) {
    console.warn('The invite could not be kept', error);
  }
  return '/';
}
