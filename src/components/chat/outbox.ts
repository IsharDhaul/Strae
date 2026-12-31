// Messages on their way. They live outside the screen, so one written without a signal still goes when
// you have left the chat. Closing the app loses them.

import { AppState } from 'react-native';

import type { ChatSource } from '@/components/chat/chat-source';
import { toDataError } from '@/components/trips/use-load';
import type { Timestamp } from '@/lib/shapes';

export type Outgoing = {
  id: string;
  text: string;
  sentAt: Timestamp;
  /** `waiting` goes by itself once there is a connection. `failed` needs a tap */
  state: 'sending' | 'waiting' | 'failed';
};

type Entry = Outgoing & { tripId: string; fromId: string; source: ChatSource; getMyId: () => Promise<string> };

const RETRY_MS = 8000;

let entries: Entry[] = [];
let isBusy = false;
let timer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

export function watchOutbox(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

/** The same array until something in it changes, which React needs. */
export const readOutbox = (): readonly (Outgoing & { tripId: string; fromId: string })[] => entries;

function set(next: Entry[]) {
  entries = next;
  listeners.forEach((onChange) => onChange());
}

const update = (id: string, state: Outgoing['state']) =>
  set(entries.map((entry) => (entry.id === id ? { ...entry, state } : entry)));

export function post(entry: Omit<Entry, 'state'>) {
  set([...entries, { ...entry, state: 'sending' }]);
  void sendWaiting();
}

export function tryAgain(id: string) {
  update(id, 'sending');
  void sendWaiting();
}

/** Takes it out once the chat itself has it, so it never shows twice or blinks. */
export function clearSent(ids: Set<string>) {
  if (entries.some(({ id }) => ids.has(id))) set(entries.filter(({ id }) => !ids.has(id)));
}

/** One after the other, so messages arrive in the order they were written. */
export async function sendWaiting(): Promise<void> {
  if (isBusy) return;
  isBusy = true;
  const tried = new Set<string>();
  for (;;) {
    const next = entries.find(({ id, state }) => state !== 'failed' && !tried.has(id));
    if (!next) break;
    tried.add(next.id);
    try {
      // Someone else may have signed in since. It must never go out under their name.
      if ((await next.getMyId()) !== next.fromId) {
        set(entries.filter(({ id }) => id !== next.id));
        continue;
      }
      await next.source.sendMessage(next.tripId, { id: next.id, kind: 'message', text: next.text });
      set(entries.filter(({ id }) => id !== next.id));
    } catch (error) {
      if (toDataError(error).reason !== 'offline') {
        update(next.id, 'failed');
        continue;
      }
      set(entries.map((entry) => (entry.state === 'sending' ? { ...entry, state: 'waiting' } : entry)));
      break;
    }
  }
  isBusy = false;
  if (timer) clearTimeout(timer);
  timer = entries.some(({ state }) => state !== 'failed') ? setTimeout(() => void sendWaiting(), RETRY_MS) : null;
}

AppState.addEventListener('change', (state) => {
  if (state === 'active' && entries.length > 0) void sendWaiting();
});
