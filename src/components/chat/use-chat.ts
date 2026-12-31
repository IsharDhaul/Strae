// One trip's chat: what has been said so far, kept fresh while the screen is open, plus the messages
// and answers that are still on their way.

import { uuid } from 'expo';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';

import { successTap, warningTap } from '@/components/clip/haptics';
import { chatSourceFor } from '@/components/chat/chat-source';
import { clearSent, post, readOutbox, sendWaiting, tryAgain, watchOutbox } from '@/components/chat/outbox';
import { hasPassed, passedLine } from '@/components/chat/words';
import { toDataError } from '@/components/trips/use-load';
import type { Answer, ChatItem, DataError, Timestamp, Vote } from '@/lib/shapes';

/** An answer the server has not confirmed. */
export type SentAnswer = { answer: Answer; hasFailed: boolean };
/** A vote that passed while you watched. Only this screen knows when, so the line goes when you leave. */
export type PassedLine = { id: string; at: Timestamp; text: string };

export function useChat(tripId: string, getMyId: () => Promise<string>, onPassed: () => void) {
  const source = chatSourceFor(tripId);
  const [items, setItems] = useState<ChatItem[] | null>(null);
  const [error, setError] = useState<DataError | null>(null);
  const [answers, setAnswers] = useState<Record<string, SentAnswer>>({});
  const [passed, setPassed] = useState<PassedLine[]>([]);
  const [hasOlder, setHasOlder] = useState(false);
  const outbox = useSyncExternalStore(watchOutbox, readOutbox, readOutbox);

  const pages = useRef(1);
  const running = useRef<Promise<void> | null>(null);
  const isStale = useRef(false);
  const openVotes = useRef(new Set<string>());
  const whenPassed = useRef(onPassed);
  useEffect(() => {
    whenPassed.current = onPassed;
  }, [onPassed]);

  /** Reads every page that is open again, because a vote further up can change too. */
  const load = useCallback(async () => {
    // Changes that come in meanwhile are read once more at the end, not once each.
    while (isStale.current) {
      isStale.current = false;
      try {
        let all: ChatItem[] = [];
        let cursor: string | null = null;
        for (let page = 0; page < pages.current; page += 1) {
          const next = await source.getChat(tripId, cursor);
          all = [...next.items, ...all];
          cursor = next.nextCursor;
          if (cursor === null) break;
        }
        const votes = all.flatMap((item) => (item.kind === 'vote' ? [item.vote] : []));
        const justPassed = votes.filter((vote) => openVotes.current.has(vote.id) && hasPassed(vote));
        openVotes.current = new Set(votes.filter(({ result }) => result === null).map(({ id }) => id));
        if (justPassed.length > 0) {
          const at = new Date().toISOString();
          const lines = justPassed.flatMap((vote) => {
            const text = passedLine(vote);
            return text ? [{ id: `passed-${vote.id}`, at, text }] : [];
          });
          setPassed((before) => [...before, ...lines]);
          successTap();
          whenPassed.current();
        }
        setItems(all);
        setHasOlder(cursor !== null);
        setError(null);
        clearSent(new Set(all.map(({ id }) => id)));
      } catch (failure) {
        setError(toDataError(failure));
      }
    }
  }, [source, tripId]);

  /** Done once the chat is as fresh as this moment, even if a read was already on its way. */
  const reload = useCallback(async () => {
    isStale.current = true;
    running.current ??= load().finally(() => {
      running.current = null;
    });
    await running.current;
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      void reload();
      return source.watchChat(tripId, () => {
        void reload();
        // Also called when a lost connection is back.
        void sendWaiting();
      });
    }, [reload, source, tripId]),
  );

  const loadOlder = () => {
    if (!hasOlder || running.current) return;
    pages.current += 1;
    void reload();
  };

  const send = async (text: string) => {
    const id = uuid.v4();
    post({ id, text, sentAt: new Date().toISOString(), tripId, fromId: await getMyId(), source, getMyId });
  };

  const answer = async (vote: Vote, choice: Answer): Promise<DataError | null> => {
    const settle = (next: SentAnswer | null) =>
      setAnswers(({ [vote.id]: _, ...others }) => (next ? { ...others, [vote.id]: next } : others));
    settle({ answer: choice, hasFailed: false });
    try {
      await source.castVote(vote.id, choice);
      await reload();
      settle(null);
      return null;
    } catch (failure) {
      const problem = toDataError(failure);
      const isClosed = problem.reason === 'expired';
      settle(isClosed ? null : { answer: choice, hasFailed: true });
      warningTap();
      if (isClosed) void reload();
      return problem;
    }
  };

  const mine = useMemo(() => {
    const arrived = new Set(items?.map(({ id }) => id));
    return outbox.filter((message) => message.tripId === tripId && !arrived.has(message.id));
  }, [outbox, items, tripId]);

  return { source, items, error, outgoing: mine, answers, passed, reload, loadOlder, send, tryAgain, answer };
}
