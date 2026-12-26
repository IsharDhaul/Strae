-- What the boards and the scroll under Home still needed (B3 and B7 in docs/phase-1.md): how many
-- people are on a board, how many are behind you, each row's countries and days away, and what
-- friends did lately.

-- Same rules as before. Only what comes back is new, and Postgres can't change that in place.
drop function public.get_board(text, text, integer);
create function public.get_board(measure text, audience text, after integer default 0)
returns table (place integer, line integer, user_id uuid, name text, username text, photo_path text, value integer,
  countries integer, days_away integer, is_me boolean, behind integer, people_count integer)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  me uuid := auth.uid();
  people uuid[];
begin
  if not exists (select 1 from public.users as u where u.id = me) then
    raise exception 'signed out' using errcode = '42501';
  end if;
  if measure is null or measure not in ('cities', 'countries', 'days-away', 'flights')
     or audience is null or audience not in ('friends', 'everyone') or after is null or after < 0 then
    raise exception 'no such board' using errcode = '22023';
  end if;
  if audience = 'everyone' then
    if not private.is_adult() then
      raise exception 'not allowed under 18' using errcode = '42501';
    end if;
    -- Only people who chose Everyone, which the asker may not have.
    people := array(select u.id from public.users as u where u.visibility = 'everyone');
  else
    people := array(
      select me union
      select case when f.requester_id = me then f.addressee_id else f.requester_id end
      from public.friendships as f where f.status = 'accepted' and me in (f.requester_id, f.addressee_id));
  end if;
  return query
    with counted as (
      -- Among everyone, only trips since joining count.
      select g.user_id, g.countries, g.days_away,
        coalesce(case measure when 'cities' then g.cities when 'countries' then g.countries
          when 'days-away' then g.days_away else g.flights end, 0) as value
      from private.globe_counts(people, audience = 'everyone') as g
      where g.user_id in (select private.visible_globe_ids())
        and g.user_id not in (select h.hidden_id from public.board_hides as h where h.user_id = me)
    ), placed as (
      -- People with the same number share a place.
      select c.*, rank() over (order by c.value desc)::integer as place,
             row_number() over (order by c.value desc, u.username, u.id)::integer as line,
             (count(*) over () - count(*) over (order by c.value desc))::integer as behind,
             count(*) over ()::integer as people_count,
             u.name, u.username, u.photo_path
      from counted as c join public.users as u on u.id = c.user_id
    )
    select p.place, p.line, p.user_id, p.name, p.username, p.photo_path, p.value, p.countries, p.days_away,
           p.user_id = me, p.behind, p.people_count
    from placed as p
    where (p.line > after and p.line <= after + 50) or p.user_id = me
    order by p.line;
end $$;
comment on function public.get_board is
  'Fifty rows after the first "after", and always your own row if you are on the board, which its "line" tells apart. "behind" is how many people have a lower number. Measures: cities, countries, days-away, flights. Audiences: friends, everyone.';

alter table public.rankings add column ranked_at timestamptz not null default now();
comment on column public.rankings.ranked_at is 'When it was first ranked. updated_at also moves when another ranking shifts this one.';

-- Newest first and without a date (PRD rules 15 and 21). A trip added from photos or by hand is not
-- news, so only trips planned in Strae count as finished.
create function public.get_friend_activity()
returns table (id uuid, user_id uuid, name text, username text, photo_path text, did text, city_id integer)
language sql stable security definer set search_path = '' as $$
  with friends as (
    select case when f.requester_id = auth.uid() then f.addressee_id else f.requester_id end as id
    from public.friendships as f
    where f.status = 'accepted' and auth.uid() in (f.requester_id, f.addressee_id)
    intersect select private.visible_globe_ids()
  ), happened as (
    select p.id, p.user_id, 'finished-trip' as did, v.city_id, coalesce(v.over_on::timestamptz, p.created_at) as at
    from public.past_trips as p
    join public.visits as v on v.past_trip_id = p.id and v.position = 1
    where p.added_from = 'strae' and p.user_id in (select f.id from friends as f)
      and (v.is_over or v.over_on <= (now() - interval '12 hours')::date)
    union all
    -- Someone's first try at a place is the news. Every later one renumbers the whole list.
    select r.id, r.user_id, 'ranked-city', r.city_id, r.ranked_at
    from public.rankings as r
    where r.kind = 'city' and r.user_id in (select f.id from friends as f)
      and exists (select 1 from public.shared_visits as v where v.user_id = r.user_id and v.city_id = r.city_id)
  )
  select h.id, u.id, u.name, u.username, u.photo_path, h.did, h.city_id
  from happened as h join public.users as u on u.id = h.user_id
  order by h.at desc, h.id
  limit 20;
$$;
comment on function public.get_friend_activity is
  'The last 20 things friends did: a finished Strae trip, or a city ranked for the first time. The order is all it says about when.';

revoke execute on function public.get_board, public.get_friend_activity from public, anon;
grant execute on function public.get_board, public.get_friend_activity to authenticated;
