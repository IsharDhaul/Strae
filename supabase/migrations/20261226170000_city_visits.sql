-- Counting miles automatically (B3 in docs/phase-1.md, PRD section 6.5 and rule 20): the city the
-- app was opened in. The phone leaves out anything near home before it ever calls this.

create function public.record_city_visit(city_id integer, from_main_city boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  last public.visits;
  away_since timestamptz;
begin
  if me is null then
    raise exception 'signed out' using errcode = '42501';
  end if;
  -- One at a time, so two openings together don't both add the city.
  perform 1 from public.users as u where u.id = me for update;
  if not private.is_adult() then
    raise exception 'not allowed under 18' using errcode = '42501';
  end if;
  if city_id is null or from_main_city is null then
    raise exception 'a city, and whether they came from their main city' using errcode = '22023';
  end if;
  -- A Strae trip counts its own miles once it ends. A day either side, because the day differs by
  -- where they are.
  if exists (select 1 from public.trip_members as m join public.trips as t on t.id = m.trip_id
             where m.user_id = me and current_date between t.starts_on - 1 and t.ends_on + 1) then
    return;
  end if;

  select * into last from public.visits as v
    where v.user_id = me and v.source = 'app-open' order by v.created_at desc, v.id limit 1;
  -- Still there. The half day also covers a phone that sends the same visit again after losing its
  -- connection.
  if last.id is null or last.city_id <> record_city_visit.city_id
     or (from_main_city and last.created_at < clock_timestamp() - interval '12 hours') then
    insert into public.visits (user_id, city_id, miles_from_previous, source, before_joining, is_over, created_at)
      values (me, record_city_visit.city_id,
        case when not from_main_city then private.city_miles(last.city_id, record_city_visit.city_id) end,
        'app-open', false, false, clock_timestamp());
  end if;

  -- Rule 15: friends see none of these cities until a month after the last time the app was opened
  -- on the way, because nothing says when someone has really left.
  select max(v.created_at) into away_since from public.visits as v
    where v.user_id = me and v.source = 'app-open' and v.miles_from_previous is null;
  update public.visits as v set over_on = current_date + 31
    where v.user_id = me and v.source = 'app-open' and v.created_at >= away_since
      and v.over_on is distinct from current_date + 31;
end $$;
comment on function public.record_city_visit is
  'The city an adult opened the app in, away from home. Without miles, they came from their main city, which only the phone knows. Does nothing during a Strae trip, which counts its own miles.';
revoke execute on function public.record_city_visit from public, anon;
grant execute on function public.record_city_visit to authenticated;
