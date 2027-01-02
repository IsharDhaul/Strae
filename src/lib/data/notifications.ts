// The list behind the bell, and which kinds may be pushed. The database writes the list itself.
// Nothing is pushed to a phone yet: that waits for the development build (F4).

import { ask, myId } from '../request';
import { PERSON, toPersonOrNull } from '../rows';
import type { Answer, AppNotification, NotificationSettings, NotificationTarget, Page } from '../shapes';
import { supabase } from '../supabase';

const PAGE = 50;

/** Open votes first, because they close. Then newest first. */
export async function getNotifications(cursor: string | null = null): Promise<Page<AppNotification>> {
  const me = await myId();
  let request = supabase
    .from('notifications')
    .select(LINE)
    // Nothing writes this kind in Phase 1.
    .neq('kind', 'board')
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(PAGE);
  if (cursor !== null) {
    const [at, id] = cursor.split('|');
    request = request.or(`created_at.lt."${at}",and(created_at.eq."${at}",id.lt.${id})`);
  }
  const [rows, openVotes, waiting] = await Promise.all([
    ask(request),
    ask(
      supabase
        .from('notifications')
        .select(LINE.replace('poll:trip_polls(', 'poll:trip_polls!inner(') as typeof LINE)
        .eq('poll.status', 'open')
        .order('created_at', { ascending: false })
        .order('id', { ascending: false }),
    ),
    ask(supabase.from('friendships').select('requester_id').eq('addressee_id', me).eq('status', 'requested')),
  ]);
  const requesters = new Set(waiting.map((row) => row.requester_id));
  const oldest = rows[rows.length - 1];
  // The open votes are all on the first page, so they are left out wherever they would come by date.
  const others = rows.filter((row) => row.poll?.status !== 'open');
  const shown = cursor === null ? [...openVotes, ...others] : others;
  return {
    items: shown.map((row) => toNotification(row, me, requesters)),
    nextCursor: rows.length === PAGE ? `${oldest.created_at}|${oldest.id}` : null,
  };
}

export async function markNotificationsRead(notificationIds: string[]): Promise<void> {
  if (notificationIds.length === 0) return;
  await ask(
    supabase
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .in('id', notificationIds)
      .is('read_at', null),
  );
}

export async function getNotificationSettings(): Promise<NotificationSettings> {
  return toSettings(await ask(supabase.from('notification_settings').select().eq('user_id', await myId()).single()));
}

export async function updateNotificationSettings(
  changes: Partial<NotificationSettings>,
): Promise<NotificationSettings> {
  const row = {
    vote: changes.vote,
    plan_change: changes['plan-change'],
    message: changes.message,
    friend_request: changes['friend-request'],
    suggestion: changes.suggestion,
  };
  if (Object.values(row).every((value) => value === undefined)) return getNotificationSettings();
  return toSettings(
    await ask(supabase.from('notification_settings').update(row).eq('user_id', await myId()).select().single()),
  );
}

/** Call after the user allows notifications, and again whenever the token changes. */
export async function savePushToken(token: string): Promise<void> {
  await ask(supabase.rpc('save_push_token', { token }));
}

// ---------- Helpers ----------

const LINE = `id, kind, body, opens, actor_id, created_at, read_at, actor:people!notifications_actor_id_fkey(${PERSON}), trip:trips(id, name), poll:trip_polls(id, status, closes_at, answers:poll_votes(user_id, answer))` as const;

type LineRow = {
  id: string;
  kind: AppNotification['kind'] | 'board';
  body: string;
  opens: unknown;
  actor_id: string | null;
  created_at: string;
  read_at: string | null;
  actor: Parameters<typeof toPersonOrNull>[0];
  trip: { id: string; name: string } | null;
  poll: {
    id: string;
    status: 'open' | 'passed' | 'failed';
    closes_at: string;
    answers: { user_id: string; answer: Answer }[];
  } | null;
};

function toNotification(row: LineRow, me: string, requesters: Set<string>): AppNotification {
  return {
    id: row.id,
    kind: row.kind as AppNotification['kind'],
    text: row.body,
    person: toPersonOrNull(row.actor),
    trip: row.trip,
    vote:
      row.poll?.status === 'open'
        ? {
            id: row.poll.id,
            closesAt: row.poll.closes_at,
            myAnswer: row.poll.answers.find((answer) => answer.user_id === me)?.answer ?? null,
          }
        : null,
    friendRequestFromId:
      row.kind === 'friend-request' && row.actor_id !== null && requesters.has(row.actor_id) ? row.actor_id : null,
    // The database writes it in this shape (supabase/migrations/20261226120000_notifications.sql).
    opens: row.opens as NotificationTarget,
    createdAt: row.created_at,
    isRead: row.read_at !== null,
  };
}

function toSettings(row: {
  vote: boolean;
  plan_change: boolean;
  message: boolean;
  friend_request: boolean;
  suggestion: boolean;
}): NotificationSettings {
  return {
    vote: row.vote,
    'plan-change': row.plan_change,
    message: row.message,
    'friend-request': row.friend_request,
    suggestion: row.suggestion,
  };
}
