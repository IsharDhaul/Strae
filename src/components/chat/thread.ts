// Turns a chat into the lines on screen, newest first: the days between, who starts and ends a run of
// messages, and where the question about notifications goes.

import type { Outgoing } from '@/components/chat/outbox';
import type { PassedLine } from '@/components/chat/use-chat';
import { dayLine, senderName } from '@/components/chat/words';
import type { ChatItem, Vote } from '@/lib/shapes';

type Said = Extract<ChatItem, { kind: 'message' | 'clip' }>;

export type Line = { id: string } & (
  | { kind: 'quiet'; text: string }
  | { kind: 'said'; item: Said; isMine: boolean; isFirst: boolean; isLast: boolean }
  | { kind: 'vote'; vote: Vote }
  | { kind: 'suggestion'; item: Extract<ChatItem, { kind: 'suggestion' }> }
  | { kind: 'ask' }
  | { kind: 'unsent'; message: Outgoing }
);

type Chat = {
  items: ChatItem[];
  outgoing: Outgoing[];
  passed: PassedLine[];
  myId: string | null;
  /** Whether notifications have still to be asked for */
  asks: boolean;
};

export function toLines({ items, outgoing, passed, myId, asks }: Chat): Line[] {
  const lines: Line[] = [];
  const isSaid = (item: ChatItem | undefined): item is Said => item?.kind === 'message' || item?.kind === 'clip';
  // The newest vote this person can answer. Someone under 18 isn't asked about a casino or adult venue.
  const askedAt = asks ? items.findLast((item) => item.kind === 'vote' && item.vote.result === null && item.vote.place !== null)?.id : undefined;
  const waiting = [...passed];

  items.forEach((item, index) => {
    while (waiting.length > 0 && waiting[0].at < item.sentAt) {
      const { id, text } = waiting.splice(0, 1)[0];
      lines.push({ id, kind: 'quiet', text });
    }
    const before = items[index - 1];
    const day = dayLine(item.sentAt);
    const isNewDay = !before || dayLine(before.sentAt) !== day;
    if (isNewDay) lines.push({ id: `day-${item.id}`, kind: 'quiet', text: day });

    if (isSaid(item)) {
      const after = items[index + 1];
      const isWith = (other: ChatItem | undefined) => isSaid(other) && other.from?.id === item.from?.id;
      lines.push({
        id: item.id,
        kind: 'said',
        item,
        isMine: item.from !== null && item.from.id === myId,
        isFirst: isNewDay || !isWith(before),
        isLast: !isWith(after) || dayLine(after.sentAt) !== day,
      });
    } else if (item.kind === 'vote') {
      lines.push({ id: item.id, kind: 'vote', vote: item.vote });
      if (item.id === askedAt) lines.push({ id: 'ask', kind: 'ask' });
    } else if (item.kind === 'suggestion') {
      lines.push({ id: item.id, kind: 'suggestion', item });
    } else if (item.kind === 'joined') {
      lines.push({ id: item.id, kind: 'quiet', text: `${senderName(item.person)} joined` });
    }
  });
  waiting.forEach(({ id, text }) => lines.push({ id, kind: 'quiet', text }));
  outgoing.forEach((message) => lines.push({ id: message.id, kind: 'unsent', message }));
  return lines.reverse();
}
