-- What the three of us agreed about trips and friends on December 26 (docs/decisions.md): a budget
-- of nothing, being found by phone number, dropping an idea, leaving a trip you own, what a group
-- liked, and one reminder for each vote.

alter table public.trips drop constraint trips_budget_amount_check,
  add constraint trips_budget_amount_check check (budget_amount >= 0);
alter table public.users drop constraint users_daily_budget_amount_check,
  add constraint users_daily_budget_amount_check check (daily_budget_amount >= 0);

-- ---------- Being found by phone number ----------

alter table public.users add column findable_by_phone boolean;
update public.users set findable_by_phone = birth_date <= current_date - interval '18 years';
alter table public.users alter column findable_by_phone set not null;
comment on column public.users.findable_by_phone is
  'Whether someone with their number in contacts can find them. Starts on for adults and off under 18. It does not change by itself at 18.';
grant update (findable_by_phone) on public.users to authenticated;

create function private.start_findable() returns trigger language plpgsql set search_path = '' as $$
begin
  new.findable_by_phone := coalesce(new.findable_by_phone, new.birth_date <= current_date - interval '18 years');
  return new;
end $$;
create trigger start_findable before insert on public.users
  for each row execute function private.start_findable();

-- As before, but it leaves out anyone who has turned this off.
create or replace function public.match_contacts(phone_hashes text[])
returns table (id uuid, name text, username text, photo_path text)
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  asked integer := coalesce(cardinality(phone_hashes), 0);
  allowed integer := coalesce((select (value #>> '{}')::integer from public.config where key = 'contact_lookups_per_day'), 5000);
  used integer;
begin
  if not exists (select 1 from public.users as u where u.id = me) then
    raise exception 'signed out' using errcode = '42501';
  end if;
  if asked = 0 then
    return;
  end if;
  delete from public.contact_lookups as l where l.user_id = me and l.day < current_date;
  insert into public.contact_lookups as l (user_id, numbers) values (me, asked)
    on conflict on constraint contact_lookups_pkey do update set numbers = l.numbers + excluded.numbers
    returning l.numbers into used;
  if used > allowed then
    raise exception 'too many tries';
  end if;
  return query
    select u.id, u.name, u.username, u.photo_path
    from public.users as u
    join auth.users as login on login.id = u.id
    where u.phone_verified_at is not null and u.findable_by_phone and u.id <> me
      and u.id not in (select private.blocked_ids())
      -- Supabase keeps the number without its plus sign.
      and encode(sha256(convert_to('+' || ltrim(login.phone, '+'), 'UTF8')), 'hex') = any (phone_hashes)
    order by u.name, u.id;
end $$;

-- ---------- Trips ----------

create or replace function public.remove_trip_idea(idea_id uuid) returns void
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
  if (select count(*) from public.trip_members as m where m.trip_id = trip) > 1
     and not exists (select 1 from public.trips as t where t.id = trip and t.owner_id = auth.uid())
     and not exists (select 1 from public.trip_members as m
       where m.trip_id = trip and m.user_id = auth.uid() and m.is_contributor) then
    raise exception 'only the owner or a contributor can drop an idea' using errcode = '42501';
  end if;
  delete from public.trip_ideas where id = idea_id;
end $$;
comment on function public.remove_trip_idea is
  'Drops an idea at once, even one the group voted for. In a group, only for the owner or a contributor.';

create function public.leave_trip(trip_id uuid, next_owner_id uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  owner uuid;
begin
  select t.owner_id into owner from public.trips as t
    where t.id = leave_trip.trip_id and t.id in (select private.my_trip_ids()) for update;
  if not found then
    raise exception 'not found' using errcode = '42501';
  end if;
  if owner = me and next_owner_id is not null then
    if next_owner_id = me or not exists (
      select 1 from public.trip_members as m where m.trip_id = leave_trip.trip_id and m.user_id = next_owner_id) then
      raise exception 'the new owner must be on the trip' using errcode = 'P0002';
    end if;
    update public.trips as t set owner_id = next_owner_id where t.id = leave_trip.trip_id;
  end if;
  delete from public.trip_members as m where m.trip_id = leave_trip.trip_id and m.user_id = me;
end $$;
comment on function public.leave_trip is
  'An owner can pick who gets the trip. With nobody picked it goes to whoever joined next, and a trip with nobody left is deleted. The pick is ignored for anyone else.';

create function public.get_trip_likes(trip_id uuid) returns table (clip_id uuid, user_id uuid)
language sql stable security definer set search_path = '' as $$
  select c.id, i.user_id
  from public.trips as t
  join public.trip_members as m on m.trip_id = t.id
  join public.interactions as i on i.user_id = m.user_id and i.liked_at is not null
  join public.clips as c on c.id = i.clip_id and c.city_id = t.city_id and c.status = 'live'
  where t.id = get_trip_likes.trip_id and t.id in (select private.my_trip_ids())
    and (not c.shows_nightlife or private.is_adult())
  order by c.like_count desc, c.id, m.joined_at, i.user_id;
$$;
comment on function public.get_trip_likes is
  'Who on the trip liked which clips of its city. Only for people on the trip, which is where the screen says so.';

-- ---------- Reminders ----------

alter table public.trip_polls add column nudged_at timestamptz;
comment on column public.trip_polls.nudged_at is 'When the group was reminded about this vote. It happens once.';

create function public.nudge_voters(trip_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  waiting uuid[];
  about uuid[];
begin
  perform private.lock_group_trip(nudge_voters.trip_id);
  about := array(select p.id from public.trip_polls as p
    where p.trip_id = nudge_voters.trip_id and p.status = 'open' and p.closes_at > now() and p.nudged_at is null
    order by p.closes_at, p.id);
  if cardinality(about) = 0 then
    raise exception 'too many tries';
  end if;
  waiting := array(select m.user_id from public.trip_members as m
    where m.trip_id = nudge_voters.trip_id and m.user_id <> auth.uid()
      and exists (select 1 from unnest(about) as a (id)
        where not exists (select 1 from public.poll_votes as v where v.poll_id = a.id and v.user_id = m.user_id)));
  -- With nobody to remind, the one reminder is not used up.
  if cardinality(waiting) = 0 then
    return;
  end if;
  perform private.notify(waiting, 'vote', private.name_of(auth.uid()) || ' is waiting for your vote', 'chat',
    auth.uid(), nudge_voters.trip_id, about[1]);
  update public.trip_polls as p set nudged_at = now() where p.id = any (about);
end $$;
comment on function public.nudge_voters is
  'One reminder to each person who still has votes to answer. Any member can send it, once for each vote.';

revoke execute on function private.start_findable from public;
grant execute on function private.start_findable to service_role;
revoke execute on function public.leave_trip, public.get_trip_likes, public.nudge_voters from public, anon;
grant execute on function public.leave_trip, public.get_trip_likes, public.nudge_voters to authenticated;
