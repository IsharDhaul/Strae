-- Bars and clubs in a trip with someone under 18 (B13, PRD section 6.3). Inside their own group's
-- trip they get a bar's or club's name, pin and local age, and nothing else about it. Casinos and
-- adult venues stay hidden, and so does everything we can't be sure is a bar or club.
--
-- The rule on `places` doesn't change: under 18 still can't read one nightlife row. What they may
-- know comes only from the functions here, so a photo or description can't slip out with it.

-- ---------- Telling bars and clubs apart ----------

alter table public.places
  add column minimum_age smallint,
  add column is_adult_venue boolean not null default false,
  add constraint only_bars_have_an_age check (minimum_age is null or (kind = 'nightlife' and minimum_age between 18 and 21));
comment on column public.places.minimum_age is
  'Only on a bar or club: the local drinking age, never under 18. Set by a trigger. Nightlife without one is a casino, an adult venue or unclear, and stays hidden under 18 in trips too.';
comment on column public.places.is_adult_venue is
  'Ticked by hand on an adult venue or casino that is listed as a bar. The import never changes it.';

-- The national drinking age, which can differ inside a country. Then it is the one most of it uses.
create function private.local_bar_age(country_code text) returns smallint
language sql immutable set search_path = '' as $$
  select case
    when country_code in ('AE', 'AS', 'BD', 'BH', 'CF', 'CM', 'EG', 'ET', 'FM', 'GQ', 'GU', 'ID', 'IN', 'KI', 'KZ', 'LK', 'MH',
      'MN', 'MP', 'MY', 'NR', 'OM', 'PK', 'PW', 'QA', 'SB', 'TM', 'US', 'UZ', 'WS') then 21
    when country_code in ('BJ', 'IS', 'JP', 'LT', 'PY', 'TH') then 20
    when country_code in ('CA', 'KR') then 19
    -- Also where the law allows it earlier, because Strae treats all nightlife as 18+.
    else 18
  end::smallint;
$$;

-- Open data lists some casinos and strip clubs as bars, so the name has a say too. A bar hidden by
-- mistake only reads "This place is 18+", so these words lean toward hiding.
create function private.is_bar_or_club(category text, name text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(category in ('bar', 'lounge', 'dance_club', 'brewery', 'winery', 'distillery', 'alcoholic_beverage_venue'), false)
    and name !~* concat_ws('|',
      'casino', 'カジノ', '\mgambling', '\mbetting', '\msportsbook', 'pachinko', 'パチンコ',
      '\mstrip[- ]?(club|tease|bar|show|joint|pub)', 'ストリップ', '\mgentlem[ae]n\S*\s+(strip\s+)?(club|lounge)',
      '\mswingers?\M', '\mtopless', '\m(é|e)r(o|ó)ti', '\m(lap|table|pole)[- ]?danc', '\mgo[- ]?go\M', '\mpeep[- ]?show',
      '\msex+(y|o|es)?\M', '\mxxx', '\mnud(e|ist)', '\mbrothel', '\mburdel', '\mhostess', '\mescort', '\mfetish', '\msm\M',
      '\madults?[- ]only', '\madult (club|entertainment|theat|cinema|video|shop|store)',
      'cabaret', '\msoapland', '\mgirls?[- ]?bar', 'キャバ', '風俗', 'ソープ', 'ガールズ', 'ピンサロ', 'ハプニング', 'ヘルス', '熟女', 'セクシー');
$$;

create function private.set_minimum_age() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.minimum_age := case
    when new.kind = 'nightlife' and not new.is_adult_venue and private.is_bar_or_club(new.category, new.name)
    then private.local_bar_age((select c.country_code from public.cities as c where c.id = new.city_id))
  end;
  return new;
end $$;
create trigger set_minimum_age before insert or update of kind, category, name, city_id, is_adult_venue, minimum_age
  on public.places for each row execute function private.set_minimum_age();

-- The trigger fills in the ones that are already there.
update public.places set minimum_age = null where kind = 'nightlife';

-- ---------- What someone under 18 gets ----------

-- Someone under 18, on a trip with at least one person who isn't.
create function private.may_know_bars(trip uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select not private.is_adult()
    and trip in (select private.my_trip_ids())
    and exists (select 1 from public.trip_members as m join public.users as u on u.id = m.user_id
      where m.trip_id = trip and u.birth_date <= current_date - interval '18 years');
$$;

-- The clips this trip liked, as in get_trip_likes, but with the ones someone under 18 can't see.
create function private.liked_nightlife(trip uuid) returns table (place_id uuid, user_id uuid)
language sql stable security definer set search_path = '' as $$
  select distinct p.id, i.user_id
  from public.trips as t
  join public.trip_members as m on m.trip_id = t.id
  join public.interactions as i on i.user_id = m.user_id and i.liked_at is not null
  join public.clips as c on c.id = i.clip_id and c.city_id = t.city_id and c.status = 'live'
  join public.clip_places as cp on cp.clip_id = c.id
  join public.places as p on p.id = cp.place_id and p.kind = 'nightlife' and not p.is_closed
  where t.id = trip;
$$;

create function public.get_trip_bars(trip_id uuid)
returns table (id uuid, name text, city_id integer, latitude double precision, longitude double precision, minimum_age smallint)
language sql stable security definer set search_path = '' as $$
  select p.id, p.name, p.city_id, p.latitude, p.longitude, p.minimum_age
  from public.places as p
  where private.may_know_bars(get_trip_bars.trip_id) and p.minimum_age is not null
    and p.id in (
      select i.place_id from public.trip_items as i where i.trip_id = get_trip_bars.trip_id
      union select i.place_id from public.trip_ideas as i where i.trip_id = get_trip_bars.trip_id
      union select v.place_id from public.trip_polls as v where v.trip_id = get_trip_bars.trip_id
      union select l.place_id from private.liked_nightlife(get_trip_bars.trip_id) as l)
  order by p.id;
$$;
comment on function public.get_trip_bars is
  'Under 18 only: the bars and clubs on their own group''s trip, in its votes, or in clips it liked. Name, pin and age, and never a casino or adult venue.';

-- As before, and now it says which place it is when that is a bar or club they may know about.
drop function public.get_hidden_trip_likes(uuid);
create function public.get_hidden_trip_likes(trip_id uuid) returns table (liked_by uuid[], bar_id uuid)
language sql stable security definer set search_path = '' as $$
  select array_agg(l.user_id order by l.user_id) as liked_by,
    case when p.minimum_age is not null and private.may_know_bars(get_hidden_trip_likes.trip_id) then p.id end as bar_id
  from private.liked_nightlife(get_hidden_trip_likes.trip_id) as l
  join public.places as p on p.id = l.place_id
  where get_hidden_trip_likes.trip_id in (select private.my_trip_ids()) and not private.is_adult()
  group by p.id
  -- Never by the place, so not even the order says which one a hidden one is.
  order by count(*) desc, liked_by, bar_id;
$$;
comment on function public.get_hidden_trip_likes is
  'Under 18 only: one row for each 18+ place in clips the trip liked, with who liked it. bar_id leads to get_trip_bars, and is null for a casino or adult venue. Adults get these from get_trip_likes.';

-- ---------- The third answer ----------

alter type public.poll_answer add value 'yes-without-me' before 'no';

-- As before, with both kinds of yes counted the same.
create or replace function private.settle_poll(poll_id uuid) returns void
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
  select count(*), count(*) filter (where v.answer <> 'no'), count(*) filter (where v.answer = 'no')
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

-- As before, and now it takes "Yes, go without me" on a bar or club, where a plain yes means "I'm in".
create or replace function public.cast_vote(poll_id uuid, answer public.poll_answer) returns public.poll_status
language plpgsql security definer set search_path = '' as $$
declare
  poll public.trip_polls;
  asks_who_is_in boolean;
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
  -- Only a vote to add a bar or club has three answers.
  asks_who_is_in := poll.kind = 'add'
    and exists (select 1 from public.places as p where p.id = poll.place_id and p.minimum_age is not null);
  if cast_vote.answer = 'yes-without-me' and not asks_who_is_in then
    raise exception 'not an answer here' using errcode = '22023';
  end if;
  if cast_vote.answer = 'yes' and asks_who_is_in and not private.is_adult() then
    raise exception 'too young to be in' using errcode = '42501';
  end if;
  insert into public.poll_votes as v (poll_id, user_id, answer) values (poll.id, auth.uid(), cast_vote.answer)
    on conflict on constraint poll_votes_pkey do update set answer = excluded.answer, cast_at = now();
  perform private.settle_poll(poll.id);
  return (select p.status from public.trip_polls as p where p.id = poll.id);
end $$;

revoke execute on function private.local_bar_age, private.is_bar_or_club, private.set_minimum_age, private.may_know_bars,
  private.liked_nightlife from public;
grant execute on function private.local_bar_age, private.is_bar_or_club, private.set_minimum_age, private.may_know_bars,
  private.liked_nightlife to service_role;
revoke execute on function public.get_trip_bars, public.get_hidden_trip_likes from public, anon;
grant execute on function public.get_trip_bars, public.get_hidden_trip_likes to authenticated;
