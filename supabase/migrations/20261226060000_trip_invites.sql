-- The server side of trips (B5 in docs/phase-1.md, PRD section 6.3): invite links, joining from one,
-- and adding places to a trip with one person on it. A group's places go through a vote instead (B6).

-- Only a scrambled copy of the link is kept, so nobody who reads the table can join with it.
create function private.invite_hash(token text) returns text
language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(token, 'UTF8')), 'hex');
$$;

create function public.create_trip_invite(trip_id uuid) returns table (token text, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  if create_trip_invite.trip_id is null
     or create_trip_invite.trip_id not in (select private.my_trip_ids()) then
    raise exception 'not found' using errcode = '42501';
  end if;
  token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  insert into public.trip_invites as i (trip_id, created_by, token_hash)
    values (create_trip_invite.trip_id, auth.uid(), private.invite_hash(token))
    returning i.expires_at into expires_at;
  return next;
end $$;
comment on function public.create_trip_invite is
  'Any member can invite. The token goes in the link and is given out only here, once. The link lasts seven days.';

-- Finds a link that still works, or says why not.
create function private.open_invite(token text) returns public.trip_invites
language plpgsql stable security definer set search_path = '' as $$
declare
  invite public.trip_invites;
begin
  if not exists (select 1 from public.users where id = auth.uid()) then
    raise exception 'signed out' using errcode = '42501';
  end if;
  select * into invite from public.trip_invites where token_hash = private.invite_hash(token);
  if not found then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  if invite.expires_at <= now() then
    raise exception 'expired';
  end if;
  return invite;
end $$;

create function public.get_trip_invite(token text) returns table (
  trip_id uuid, trip_name text, city_id integer, starts_on date, ends_on date, member_count integer,
  is_member boolean, invited_by uuid, inviter_name text, inviter_username text, inviter_photo_path text)
language plpgsql stable security definer set search_path = '' as $$
declare
  invite public.trip_invites := private.open_invite(token);
begin
  return query
    select t.id, t.name, t.city_id, t.starts_on, t.ends_on,
           (select count(*)::integer from public.trip_members as m where m.trip_id = t.id),
           t.id in (select private.my_trip_ids()),
           u.id, u.name, u.username, u.photo_path
    from public.trips as t
    -- Neither side of a block sees the other, so then the card names nobody.
    left join public.users as u on u.id = invite.created_by and u.id not in (select private.blocked_ids())
    where t.id = invite.trip_id;
end $$;
comment on function public.get_trip_invite is
  'What someone with the link sees before joining. The inviter is empty when one of the two has blocked the other.';

create function public.join_trip(token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  invite public.trip_invites := private.open_invite(token);
begin
  -- Waits for anyone else joining or being removed right now, then looks at the link again.
  perform 1 from public.trips where id = invite.trip_id for update;
  if not exists (select 1 from public.trip_invites where id = invite.id) then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  -- Opening the link twice is not an error.
  if exists (select 1 from public.trip_members where trip_id = invite.trip_id and user_id = me) then
    return invite.trip_id;
  end if;
  -- The trip's own check refuses a thirteenth person with "trip is full".
  insert into public.trip_members (trip_id, user_id) values (invite.trip_id, me);
  insert into public.chat_messages (trip_id, sender_id, kind) values (invite.trip_id, me, 'joined');
  return invite.trip_id;
end $$;
comment on function public.join_trip is 'Adds you to the trip and says so in its chat. Returns the trip.';

-- Someone who has left can't use their own old link to come back, and someone who was removed can't
-- use anyone's, so removing a person ends every open link to the trip.
create function private.end_invites() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.trips where id = old.trip_id for update;
  delete from public.trip_invites
    where trip_id = old.trip_id
      and (created_by is null or created_by = old.user_id
        or (auth.uid() is not null and auth.uid() <> old.user_id));
  return old;
end $$;
create trigger end_invites before delete on public.trip_members
  for each row execute function private.end_invites();

create function public.add_trip_ideas(trip_id uuid, place_ids uuid[], clip_id uuid default null) returns void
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
  if coalesce(cardinality(place_ids), 0) not between 1 and 50 then
    raise exception 'choose 1 to 50 places' using errcode = '22023';
  end if;
  if exists (
    select 1 from unnest(place_ids) as wanted
    where not exists (
      select 1 from public.places as p
      where p.id = wanted and (p.kind <> 'nightlife' or private.is_adult()))) then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  if clip_id is not null
     and not exists (select 1 from public.clips as c where c.id = add_trip_ideas.clip_id and c.status = 'live') then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  insert into public.trip_ideas (trip_id, place_id, clip_id, added_by)
    select distinct trip.id, wanted, add_trip_ideas.clip_id, auth.uid() from unnest(place_ids) as wanted
    on conflict do nothing;
end $$;
comment on function public.add_trip_ideas is
  'Adds places at once to a trip with one person and no plan yet. A place already there stays as it was.';

create function public.remove_trip_idea(idea_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  trip uuid;
begin
  select i.trip_id into trip from public.trip_ideas as i
    where i.id = idea_id and i.trip_id in (select private.my_trip_ids());
  if not found then
    raise exception 'not found' using errcode = '42501';
  end if;
  perform 1 from public.trips where id = trip for update;
  if (select count(*) from public.trip_members as m where m.trip_id = trip) > 1 then
    raise exception 'a group trip needs a vote' using errcode = '42501';
  end if;
  delete from public.trip_ideas where id = idea_id;
end $$;
comment on function public.remove_trip_idea is 'Only on a trip with one person. How a group drops an idea is still open.';

revoke execute on function private.invite_hash, private.open_invite, private.end_invites from public;
grant execute on function private.invite_hash, private.open_invite, private.end_invites to service_role;
revoke execute on function public.create_trip_invite, public.get_trip_invite, public.join_trip,
  public.add_trip_ideas, public.remove_trip_idea from public, anon;
grant execute on function public.create_trip_invite, public.get_trip_invite, public.join_trip,
  public.add_trip_ideas, public.remove_trip_idea to authenticated;
