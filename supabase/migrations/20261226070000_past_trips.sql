-- The server side of the globe (B3 in docs/phase-1.md, PRD section 6.5): saving past trips whole,
-- turning a finished Strae trip into one, and the miles between cities.

-- Rule 15: friends never see where someone may still be. A past trip only says its month, so it
-- counts as over once the month has ended and its number of days has gone by after that.
alter table public.visits add column over_on date;
comment on column public.visits.over_on is
  'From this day it is surely over, even though is_over was false when it was saved.';

create or replace view public.shared_visits with (security_barrier) as
  select distinct v.user_id, v.city_id
  from public.visits as v
  -- Twelve hours behind, so the day has started everywhere.
  where (v.is_over or v.over_on <= (now() - interval '12 hours')::date)
    and v.user_id in (select private.visible_globe_ids());

-- Straight-line miles between two cities, rounded (PRD section 6.5).
create function private.city_miles(from_city integer, to_city integer) returns integer
language sql stable security definer set search_path = '' as $$
  select round(extensions.st_distancesphere(
      extensions.st_makepoint(a.longitude, a.latitude), extensions.st_makepoint(b.longitude, b.latitude)) / 1609.344)::integer
  from public.cities as a, public.cities as b
  where a.id = from_city and b.id = to_city;
$$;

-- Writes a past trip's cities. A trip saved before is written again whole.
create function private.save_stops(past_trip uuid, stops jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  trip public.past_trips;
  total_days integer;
  safe_on date;
  joined_month text;
  starts_from integer;
begin
  select * into strict trip from public.past_trips where id = past_trip;
  if jsonb_typeof(stops) is distinct from 'array' or jsonb_array_length(stops) not between 1 and 60 then
    raise exception 'a trip needs 1 to 60 cities' using errcode = '22023';
  end if;
  select coalesce(sum((s ->> 'days')::integer), 0) into total_days from jsonb_array_elements(stops) as s;
  -- A trip with no number of days waits a month more.
  if exists (select 1 from jsonb_array_elements(stops) as s where s ->> 'days' is null) then
    total_days := total_days + 31;
  end if;
  safe_on := case
    when trip.added_from = 'strae' then trip.ends_on + 1
    when trip.month is not null then (to_date(trip.month, 'YYYY-MM') + interval '1 month')::date + total_days
  end;
  select to_char(created_at at time zone 'utc', 'YYYY-MM') into joined_month
    from public.users where id = trip.user_id;

  -- A Strae trip that names its starting city is measured from there. Home is only a word, so the
  -- phone works those miles out itself.
  select t.starts_from_city_id into starts_from from public.trips as t where t.id = trip.trip_id;

  delete from public.visits where past_trip_id = past_trip;
  insert into public.visits (user_id, past_trip_id, city_id, position, days, miles_from_previous,
    travel_mode, source, before_joining, is_over, over_on)
  select trip.user_id, past_trip, s.city_id, s.position, s.days,
    private.city_miles(lag(s.city_id, 1, starts_from) over (order by s.position), s.city_id),
    (select l.mode from public.trip_legs as l
      where l.trip_id = trip.trip_id and l.to_city_id = s.city_id order by l.position limit 1),
    trip.added_from::text::public.visit_source,
    -- Only a month is known, so a trip in the month someone joined counts as before.
    case when trip.added_from = 'strae' then false else coalesce(trip.month <= joined_month, true) end,
    safe_on is null or safe_on <= (now() - interval '12 hours')::date, safe_on
  from (select (value ->> 'city_id')::integer as city_id, (value ->> 'days')::smallint as days, ordinality::smallint as position
        from jsonb_array_elements(stops) with ordinality) as s;
end $$;

create function private.check_month(month text) returns void
language plpgsql stable set search_path = '' as $$
begin
  -- Fourteen hours ahead, because the new month starts there first.
  if month > to_char((now() at time zone 'utc') + interval '14 hours', 'YYYY-MM') then
    raise exception 'that month has not started' using errcode = '22023';
  end if;
end $$;

create function public.add_past_trips(trips jsonb) returns setof uuid
language plpgsql security definer set search_path = '' as $$
declare
  trip jsonb;
  new_id uuid;
begin
  if auth.uid() is null then
    raise exception 'signed out' using errcode = '42501';
  end if;
  if jsonb_typeof(trips) is distinct from 'array' or jsonb_array_length(trips) > 500 then
    raise exception 'send up to 500 trips' using errcode = '22023';
  end if;
  for trip in select value from jsonb_array_elements(trips) loop
    if trip ->> 'added_from' is null or trip ->> 'added_from' not in ('photos', 'by-hand') then
      raise exception 'a past trip comes from photos or by hand' using errcode = '22023';
    end if;
    perform private.check_month(trip ->> 'month');
    insert into public.past_trips (user_id, name, added_from, month)
      values (auth.uid(), trip ->> 'name', (trip ->> 'added_from')::public.past_trip_source, trip ->> 'month')
      returning id into new_id;
    perform private.save_stops(new_id, trip -> 'stops');
    return next new_id;
  end loop;
end $$;
comment on function public.add_past_trips is
  'All of them or none. Each is {name, added_from, month, stops: [{city_id, days}]}: all that may leave the phone (PRD rule 16). Returns their IDs in the same order.';

create function public.replace_past_trip(past_trip_id uuid, trip jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  old public.past_trips;
begin
  select * into old from public.past_trips
    where id = replace_past_trip.past_trip_id and user_id = auth.uid() for update;
  if not found then
    raise exception 'not found' using errcode = '42501';
  end if;
  perform private.check_month(trip ->> 'month');
  -- Where it came from never changes, and a trip planned in Strae keeps its own dates.
  update public.past_trips
    set name = trip ->> 'name', month = case when old.added_from = 'strae' then old.month else trip ->> 'month' end
    where id = old.id;
  perform private.save_stops(old.id, trip -> 'stops');
end $$;
comment on function public.replace_past_trip is 'Saves a renamed or corrected past trip whole. Its ranking and cards stay.';

alter table public.trip_members add column past_trip_added_at timestamptz;
comment on column public.trip_members.past_trip_added_at is
  'When the finished trip was put on this person''s globe, so one they removed does not come back.';

create function public.add_finished_trips() returns setof uuid
language plpgsql security definer set search_path = '' as $$
declare
  trip public.trips;
  new_id uuid;
begin
  for trip in
    -- Marking them first means two phones asking at once can't both add a trip.
    with ended as (
      update public.trip_members as m set past_trip_added_at = now()
      from public.trips as t
      where t.id = m.trip_id and m.user_id = auth.uid() and m.past_trip_added_at is null
        and t.ends_on < (now() - interval '12 hours')::date
        -- Joining a trip that had already ended is not having been there.
        and m.joined_at::date <= t.ends_on
      returning t.*)
    select * from ended order by starts_on
  loop
    insert into public.past_trips (user_id, name, added_from, trip_id, month, starts_on, ends_on)
      values (auth.uid(), trip.name, 'strae', trip.id, to_char(trip.starts_on, 'YYYY-MM'), trip.starts_on, trip.ends_on)
      returning id into new_id;
    perform private.save_stops(new_id, jsonb_build_array(
      jsonb_build_object('city_id', trip.city_id, 'days', trip.ends_on - trip.starts_on + 1)));
    return next new_id;
  end loop;
end $$;
comment on function public.add_finished_trips is
  'Puts your Strae trips that have ended on your globe, once each. The app calls it when it opens the globe.';

revoke execute on function private.city_miles, private.save_stops, private.check_month from public;
grant execute on function private.city_miles, private.save_stops, private.check_month to service_role;
revoke execute on function public.add_past_trips, public.replace_past_trip, public.add_finished_trips from public, anon;
grant execute on function public.add_past_trips, public.replace_past_trip, public.add_finished_trips to authenticated;
