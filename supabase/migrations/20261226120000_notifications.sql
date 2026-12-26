-- The list behind the bell, and live updates for trip chats (B8 and B6 in docs/phase-1.md, PRD R21).
-- The database writes each line itself, so nothing that opens a vote or sends a message can forget
-- to. The switches in notification_settings are for pushes, which are not built yet: the list
-- always has everything. No line names a place, because a member under 18 may not see it.

create function private.notify(people uuid[], kind public.notification_kind, body text, opens text,
  actor uuid default null, trip uuid default null, poll uuid default null) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, kind, body, opens, actor_id, trip_id, poll_id)
  select person, notify.kind, notify.body,
         jsonb_strip_nulls(jsonb_build_object('kind', notify.opens, 'tripId', notify.trip)), notify.actor, notify.trip, notify.poll
  from unnest(people) as person
  where person is distinct from notify.actor;
$$;

create function private.name_of(person uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select u.name from public.users as u where u.id = person), 'Someone');
$$;

create function private.members_of(trip uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select array(select m.user_id from public.trip_members as m where m.trip_id = trip);
$$;

create function private.notify_vote() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  who text := case when new.is_from_strae then 'Strae' else private.name_of(new.proposed_by) end;
begin
  -- A clip with several places opens several votes in one step, and that is one line.
  if exists (
    select 1 from public.trip_polls as p
    where p.trip_id = new.trip_id and p.id <> new.id and p.opened_at = new.opened_at
      and p.proposed_by is not distinct from new.proposed_by and p.kind = new.kind) then
    return null;
  end if;
  perform private.notify(private.members_of(new.trip_id), 'vote',
    who || case new.kind when 'remove' then ' asked to drop a stop' else ' put a place to the vote' end,
    'chat', new.proposed_by, new.trip_id, new.id);
  return null;
end $$;
create trigger notify_vote after insert on public.trip_polls
  for each row when (new.status = 'open') execute function private.notify_vote();

create function private.notify_removed_stop() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.notify(private.members_of(new.trip_id), 'plan-change', 'The group voted to drop a stop', 'trip', null, new.trip_id);
  return null;
end $$;
create trigger notify_removed_stop after update of status on public.trip_polls
  for each row when (old.status = 'open' and new.result = 'removed') execute function private.notify_removed_stop();

create function private.notify_dates() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.notify(private.members_of(new.id), 'plan-change',
    case when auth.uid() is null then 'The dates changed' else private.name_of(auth.uid()) || ' changed the dates' end,
    'trip', auth.uid(), new.id);
  return null;
end $$;
create trigger notify_dates after update of starts_on, ends_on on public.trips
  for each row when ((old.starts_on, old.ends_on) is distinct from (new.starts_on, new.ends_on))
  execute function private.notify_dates();

create function private.notify_chat() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  people uuid[] := private.members_of(new.trip_id);
begin
  if new.kind = 'suggestion' then
    perform private.notify(people, 'suggestion', 'Strae has an idea for your trip', 'chat', null, new.trip_id);
    return null;
  end if;
  -- One unread line for each chat, moved up by every new message.
  delete from public.notifications as n
    where n.trip_id = new.trip_id and n.kind = 'message' and n.read_at is null and n.user_id <> new.sender_id;
  perform private.notify(people, 'message',
    private.name_of(new.sender_id) || case new.kind when 'clip' then ' shared a clip' else ' sent a message' end,
    'chat', new.sender_id, new.trip_id);
  return null;
end $$;
create trigger notify_chat after insert on public.chat_messages
  for each row when (new.kind in ('message', 'clip', 'suggestion')) execute function private.notify_chat();

create function private.notify_friend_request() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform private.notify(array[new.addressee_id], 'friend-request',
      private.name_of(new.requester_id) || ' wants to be friends', 'friends', new.requester_id);
  else
    -- Taken back, turned down or ended, also by a block.
    delete from public.notifications as n
      where n.user_id = old.addressee_id and n.actor_id = old.requester_id and n.kind = 'friend-request';
  end if;
  return null;
end $$;
create trigger notify_friend_request after insert on public.friendships
  for each row when (new.status = 'requested') execute function private.notify_friend_request();
create trigger forget_friend_request after delete on public.friendships
  for each row execute function private.notify_friend_request();

-- A trip someone has left has nothing more to say to them.
create function private.forget_trip_notifications() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.notifications as n where n.user_id = old.user_id and n.trip_id = old.trip_id;
  return null;
end $$;
create trigger forget_trip_notifications after delete on public.trip_members
  for each row execute function private.forget_trip_notifications();

create function public.save_push_token(token text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.users where id = auth.uid()) then
    raise exception 'signed out' using errcode = '42501';
  end if;
  if token is null or char_length(token) not between 1 and 200 then
    raise exception 'not a token' using errcode = '22023';
  end if;
  insert into public.push_tokens as t (token, user_id) values (save_push_token.token, auth.uid())
    on conflict on constraint push_tokens_pkey do update set user_id = excluded.user_id, updated_at = now();
end $$;
comment on function public.save_push_token is
  'Which phone to notify. A phone that changes hands moves to whoever signed in last.';

revoke execute on function private.notify, private.name_of, private.members_of, private.notify_vote,
  private.notify_removed_stop, private.notify_dates, private.notify_chat, private.notify_friend_request,
  private.forget_trip_notifications from public;
grant execute on function private.notify, private.name_of, private.members_of, private.notify_vote,
  private.notify_removed_stop, private.notify_dates, private.notify_chat, private.notify_friend_request,
  private.forget_trip_notifications to service_role;
revoke execute on function public.save_push_token from public, anon;
grant execute on function public.save_push_token to authenticated;

-- Live updates. Supabase sends a changed row only to people whose access rules let them read it, so
-- these reach the trip's members and nobody else. A plain Postgres doesn't have this list.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime
      add table public.chat_messages, public.trip_polls, public.poll_votes, public.notifications;
  end if;
end $$;
