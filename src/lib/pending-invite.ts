// The invite link someone last tapped, kept on the phone until they join or say not now, so Home can
// still show it after sign-up (mock 2.9). A link tapped before the app was installed is not kept.

import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const KEY = 'strae.pending-invite';
const listeners = new Set<() => void>();

/** The token in `strae://invite/…`, or null for any other link */
export const inviteTokenIn = (link: string): string | null =>
  /(?:^|\/\/|\/)invite\/([A-Za-z0-9_-]+)\/?(?:[?#].*)?$/.exec(link)?.[1] ?? null;

export async function keepInvite(token: string): Promise<void> {
  if (Platform.OS === 'web') return;
  await SecureStore.setItemAsync(KEY, token);
  listeners.forEach((listener) => listener());
}

export async function keptInvite(): Promise<string | null> {
  return Platform.OS === 'web' ? null : SecureStore.getItemAsync(KEY);
}

export async function forgetInvite(): Promise<void> {
  if (Platform.OS !== 'web') await SecureStore.deleteItemAsync(KEY);
}

/** For a link tapped while Home is already on screen */
export function onInviteKept(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
