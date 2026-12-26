-- The server side of group votes (B6 in docs/phase-1.md, PRD section 6.3). Every step locks the
-- trip first, so two answers at the same moment can't settle a vote twice.
--
-- A passed place goes to the trip's ideas for now. Giving it a day and time is the planner's job
-- (C8), because no plan may be shown that our checks have not passed (PRD rule 11).

-- Refuses places that don't exist, have closed for good, or this person may not see.
create function private.check_places(place_ids uuid[]) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if coalesce(cardinality(place_ids), 0) not between 1 and 50 then
    raise exception 'choose 1 to 50 places' using errcode = '22023';
  end if;
  if exists (
    select 1 from unnest(place_ids) as wanted
    where not exists (
      select 1 from public.places as p
      where p.id = wanted and not p.is_closed and (p.kind <> 'nightlife' or private.is_adult()))) then
    raise exception 'not found' using errcode = 'P0002';
  end if;
end $$;

-- As before, but now it also refuses a place that has closed for good.
create or replace function public.add_trip_ideas(trip_id uuid, place_ids uuid[], clip_id uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  trip public.trips;
begin
  -- Locked, so nobody joins between counting the members and adding the places.
  select * into trip from public.trips as t
    where t.id = add_trip_ideas.trip_id and t.id in (select private.my_trip_ids()) for update;
  if not found then
    raise exception 'not found' using errcode = '42501';
  end if;
  if (select count(*) from public.trip_members as m where m.trip_id = trip.id) > 1 then
    raise exception 'a group trip needs a vote' using errcode = '42501';
  end if;
  -- A planned trip needs a time that fits, which only the planner can find (C8).
  if trip.plan_checked_at is not null then
    raise exception 'the trip already has a plan' using errcode = '55000';
  end if;
  perform private.check_places(place_ids);
  if clip_id is not null
     and not exists (select 1 from public.clips as c where c.id = add_trip_ideas.clip_id and c.status = 'live') then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  insert into public.trip_ideas (trip_id, place_id, clip_id, added_by)
    select distinct trip.id, wanted, add_trip_ideas.clip_id, auth.uid() from unnest(place_ids) as wanted
    on conflict do nothing;
end $$;

-- Locks a trip the person is on, and makes sure there is a group to vote.
create function private.lock_group_trip(trip uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.trips as t where t.id = trip and t.id in (select private.my_trip_ids()) for update;
  if not found then
    raise exception 'not found' using errcode = '42501';
  end if;
  if (select count(*) from public.trip_members as m where m.trip_id = trip) < 2 then
    raise exception 'a trip with one person needs no vote' using errcode = '55000';
  end if;
end $$;

-- Closes a vote if it is decided. Only people still on the trip count. The trip is already locked.
create function private.settle_poll(poll_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  poll public.trip_polls;
  members integer;
  yes integer;
  no integer;
  passed boolean;
  outcome public.poll_result := 'left-as-is';
begin
  select * into poll from public.trip_polls as p where p.id = settle_poll.poll_id and p.status = 'open' for update;
  if not found then
    return;
  end if;
  select count(*), count(*) filter (where v.answer = 'yes'), count(*) filter (where v.answer = 'no')
    into members, yes, no
    from public.trip_members as m
    left join public.poll_votes as v on v.user_id = m.user_id and v.poll_id = poll.id
    where m.trip_id = poll.trip_id;
  -- More than half of everyone passes at once. After 48 hours it is the majority of votes cast, and
  -- a tie leaves things as they are.
  if yes * 2 > members then
    passed := true;
  elsif poll.closes_at <= now() then
    passed := yes > no;
  else
    return;
  end if;

  if passed and poll.kind = 'add' then
    insert into public.trip_ideas (trip_id, place_id, clip_id, added_by, is_from_strae)
      select poll.trip_id, poll.place_id, poll.clip_id, poll.proposed_by, poll.is_from_strae
      where not exists (select 1 from public.trip_items as i where i.trip_id = poll.trip_id and i.place_id = poll.place_id)
      on conflict do nothing;
    outcome := 'kept-as-idea';
  elsif passed and poll.kind = 'remove' then
    -- The way to the next stop started at this one, so it is no longer true.
    update public.trip_items set travel_mode = null, travel_minutes = null, travel_meters = null, travel_line = null
      where id = (
        select n.id from public.trip_items as n, public.trip_items as gone
        where gone.id = poll.trip_item_id and n.trip_id = gone.trip_id and n.day = gone.day
          and n.id <> gone.id and n.starts_at >= gone.starts_at
        order by n.starts_at limit 1);
    delete from public.trip_items where id = poll.trip_item_id;
    outcome := 'removed';
  elsif passed then
    raise exception 'swaps need the planner' using errcode = '0A000';
  end if;
  update public.trip_polls
    set status = case when passed then 'passed' else 'failed' end::public.poll_status, result = outcome, closed_at = now()
    where id = poll.id;
end $$;

-- Opens one vote, puts its card in the chat, and counts the person's own yes. The trip is locked.
create function private.open_poll(trip uuid, place uuid, what public.poll_kind, item uuid, clip uuid, from_strae boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  asker uuid := case when from_strae then null else auth.uid() end;
  new_id uuid;
begin
  insert into public.trip_polls (trip_id, place_id, kind, trip_item_id, clip_id, proposed_by, is_from_strae)
    values (trip, place, what, item, clip, asker, from_strae) returning id into new_id;
  insert into public.chat_messages (trip_id, sender_id, kind, poll_id) values (trip, asker, 'vote', new_id);
  if asker is not null then
    insert into public.poll_votes (poll_id, user_id, answer) values (new_id, asker, 'yes');
  end if;
  return new_id;
end $$;

create function public.propose_places(trip_id uuid, place_ids uuid[], clip_id uuid default null) returns setof uuid
language plpgsql security definer set search_path = '' as $$
declare
  place uuid;
begin
  perform private.lock_group_trip(propose_places.trip_id);
  perform private.check_places(place_ids);
  if clip_id is not null
     and not exists (select 1 from public.clips as c where c.id = propose_places.clip_id and c.status = 'live') then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  for place in
    select distinct wanted from unnest(place_ids) as wanted
    where not exists (select 1 from public.trip_items as i where i.trip_id = propose_places.trip_id and i.place_id = wanted)
      and not exists (select 1 from public.trip_ideas as i where i.trip_id = propose_places.trip_id and i.place_id = wanted)
      and not exists (select 1 from public.trip_polls as p
        where p.trip_id = propose_places.trip_id and p.place_id = wanted and p.status = 'open')
  loop
    return next private.open_poll(propose_places.trip_id, place, 'add', null, propose_places.clip_id, false);
  end loop;
end $$;
comment on function public.propose_places is
  'Add to trip, for a group: one vote per place. Skips places already on the trip or being voted on. Returns the new votes.';

create function public.propose_removal(trip_item_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  item public.trip_items;
  open_id uuid;
begin
  select * into item from public.trip_items as i where i.id = propose_removal.trip_item_id;
  perform private.lock_group_trip(item.trip_id);
  select p.id into open_id from public.trip_polls as p
    where p.trip_id = item.trip_id and p.place_id = item.place_id and p.status = 'open';
  -- Two people asking at once get the same vote.
  return coalesce(open_id, private.open_poll(item.trip_id, item.place_id, 'remove', item.id, null, false));
end $$;
comment on function public.propose_removal is 'Asks a group to drop a stop. Returns the vote.';

create function public.propose_suggestion(message_id uuid, place_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  trip uuid;
  vote uuid;
begin
  select m.trip_id into trip from public.chat_messages as m
    where m.id = propose_suggestion.message_id and m.kind = 'suggestion';
  perform private.lock_group_trip(trip);
  select s.poll_id into vote from public.suggestion_places as s
    where s.message_id = propose_suggestion.message_id and s.place_id = propose_suggestion.place_id;
  if not found then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  if vote is not null then
    return vote;
  end if;
  perform private.check_places(array[propose_suggestion.place_id]);
  if exists (select 1 from public.trip_items as i where i.trip_id = trip and i.place_id = propose_suggestion.place_id)
     or exists (select 1 from public.trip_ideas as i where i.trip_id = trip and i.place_id = propose_suggestion.place_id) then
    raise exception 'already on the trip' using errcode = '23505';
  end if;
  select p.id into vote from public.trip_polls as p
    where p.trip_id = trip and p.place_id = propose_suggestion.place_id and p.status = 'open';
  vote := coalesce(vote, private.open_poll(trip, propose_suggestion.place_id, 'add', null, null, true));
  update public.suggestion_places as s set poll_id = vote
    where s.message_id = propose_suggestion.message_id and s.place_id = propose_suggestion.place_id;
  return vote;
end $$;
comment on function public.propose_suggestion is
  '"Put it to a vote" on one of Strae''s suggestions. Strae has no vote of its own. Returns the vote.';

create function public.cast_vote(poll_id uuid, answer public.poll_answer) returns public.poll_status
language plpgsql security definer set search_path = '' as $$
declare
  poll public.trip_polls;
begin
  select * into poll from public.trip_polls as p where p.id = cast_vote.poll_id;
  perform 1 from public.trips as t where t.id = poll.trip_id and t.id in (select private.my_trip_ids()) for update;
  if not found then
    raise exception 'not found' using errcode = '42501';
  end if;
  -- Read again, because it may have closed while this waited for the lock.
  select * into poll from public.trip_polls as p where p.id = cast_vote.poll_id;
  if poll.status <> 'open' or poll.closes_at <= now() then
    raise exception 'expired';
  end if;
  insert into public.poll_votes as v (poll_id, user_id, answer) values (poll.id, auth.uid(), cast_vote.answer)
    on conflict on constraint poll_votes_pkey do update set answer = excluded.answer, cast_at = now();
  perform private.settle_poll(poll.id);
  return (select p.status from public.trip_polls as p where p.id = poll.id);
end $$;
comment on function public.cast_vote is
  'Saves an answer, which can change until the vote closes, and settles the vote if that decides it. Returns open or passed.';

-- With fewer people, the yes votes there already are may be more than half.
create function private.settle_after_leaving() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.trips where id = old.trip_id for update;
  if found then
    perform private.settle_poll(p.id) from public.trip_polls as p where p.trip_id = old.trip_id and p.status = 'open';
  end if;
  return null;
end $$;
create trigger settle_after_leaving after delete on public.trip_members
  for each row execute function private.settle_after_leaving();

create function private.close_due_polls() returns void
language plpgsql security definer set search_path = '' as $$
declare
  due record;
begin
  for due in select p.id, p.trip_id from public.trip_polls as p
    where p.status = 'open' and p.closes_at <= now() order by p.closes_at limit 500
  loop
    perform 1 from public.trips where id = due.trip_id for update;
    perform private.settle_poll(due.id);
  end loop;
end $$;
comment on function private.close_due_polls is 'Run every minute. Settles votes that have been open for 48 hours.';

revoke execute on function private.check_places, private.lock_group_trip, private.settle_poll, private.open_poll,
  private.settle_after_leaving, private.close_due_polls from public;
grant execute on function private.check_places, private.lock_group_trip, private.settle_poll, private.open_poll,
  private.settle_after_leaving, private.close_due_polls to service_role;
revoke execute on function public.propose_places, public.propose_removal, public.propose_suggestion, public.cast_vote
  from public, anon;
grant execute on function public.propose_places, public.propose_removal, public.propose_suggestion, public.cast_vote
  to authenticated;

-- Supabase's own timer. A plain Postgres, which some of our checks use, doesn't have it.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('close-due-polls', '* * * * *', 'select private.close_due_polls()');
  end if;
end $$;
