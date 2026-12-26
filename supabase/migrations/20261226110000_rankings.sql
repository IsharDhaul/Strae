-- The server side of Been (B7 in docs/phase-1.md, PRD section 6.4): someone's own order of
-- countries, cities and trips, the scores that come from it, and the boards. The phone asks the
-- this-or-that questions, because it already has the list, then sends where the new one belongs.

-- Works out every position and score in one list. A score only ever comes from the order: Loved is
-- 6.7 to 10, Fine 3.4 to 6.6, Not for me 0 to 3.3, spread evenly within each.
create function private.renumber(person uuid, list public.rank_kind, wanted uuid[] default null) returns void
language sql security definer set search_path = '' as $$
  with ordered as (
    select r.id, r.reaction,
           row_number() over (order by r.reaction, array_position(wanted, r.id), r.position, r.id) as place,
           row_number() over (partition by r.reaction order by array_position(wanted, r.id), r.position, r.id) as nth,
           count(*) over (partition by r.reaction) as alike
    from public.rankings as r where r.user_id = person and r.kind = list
  ), scored as (
    select o.id, o.place, round(b.high - (b.high - b.low) * (o.nth - 0.5) / o.alike, 1) as score
    from ordered as o
    join (values ('loved'::public.reaction, 6.7, 10.0), ('fine', 3.4, 6.6), ('not-for-me', 0.0, 3.3)) as b (reaction, low, high)
      on b.reaction = o.reaction
  )
  update public.rankings as r set position = s.place, score = s.score, updated_at = now()
  from scored as s
  where r.id = s.id and (r.position, r.score) is distinct from (s.place::integer, s.score);
$$;

create function public.save_ranking(
  reaction public.reaction, place integer, city_id integer default null, country_code text default null,
  past_trip_id uuid default null, answers jsonb default '[]') returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  list public.rank_kind;
  ranked uuid;
  others uuid[];
  answer jsonb;
  other uuid;
begin
  -- One change to someone's lists at a time.
  perform 1 from public.users where id = me for update;
  if not found then
    raise exception 'signed out' using errcode = '42501';
  end if;
  if num_nonnulls(city_id, country_code, past_trip_id) <> 1 or reaction is null or place is null or place < 1 then
    raise exception 'say what to rank, how it was and where it goes' using errcode = '22023';
  end if;
  list := case when city_id is not null then 'city' when country_code is not null then 'country' else 'trip' end;
  if not (case list
    when 'city' then exists (select 1 from public.visits as v where v.user_id = me and v.city_id = save_ranking.city_id)
    when 'country' then exists (
      select 1 from public.visits as v join public.cities as c on c.id = v.city_id
      where v.user_id = me and c.country_code = save_ranking.country_code)
    else exists (select 1 from public.past_trips as p where p.user_id = me and p.id = save_ranking.past_trip_id)
  end) then
    raise exception 'not found' using errcode = 'P0002';
  end if;

  select r.id into ranked from public.rankings as r
    where r.user_id = me and (r.city_id = save_ranking.city_id or r.country_code = save_ranking.country_code
      or r.past_trip_id = save_ranking.past_trip_id);
  if found then
    update public.rankings as r set reaction = save_ranking.reaction where r.id = ranked;
  else
    insert into public.rankings (user_id, kind, city_id, country_code, past_trip_id, reaction, position, score)
      values (me, list, save_ranking.city_id, save_ranking.country_code, save_ranking.past_trip_id, save_ranking.reaction,
        (select coalesce(max(r.position), 0) + 1 from public.rankings as r where r.user_id = me and r.kind = list), 0)
      returning id into ranked;
  end if;

  others := array(select r.id from public.rankings as r
    where r.user_id = me and r.kind = list and r.reaction = save_ranking.reaction and r.id <> ranked order by r.position);
  perform private.renumber(me, list, others[:place - 1] || ranked || others[place:]);

  if jsonb_typeof(answers) is distinct from 'array' or jsonb_array_length(answers) > 4 then
    raise exception 'at most four answers' using errcode = '22023';
  end if;
  for answer in select value from jsonb_array_elements(answers) loop
    -- Like against like, and only your own.
    select r.id into other from public.rankings as r
      where r.id = (answer ->> 'ranking_id')::uuid and r.user_id = me and r.kind = list and r.id <> ranked;
    if not found or answer ->> 'answer' is null or answer ->> 'answer' not in ('new-one', 'other-one', 'too-close') then
      raise exception 'not an answer' using errcode = '22023';
    end if;
    insert into public.comparisons (user_id, winner_id, loser_id, is_tie)
      values (me, case when answer ->> 'answer' = 'other-one' then other else ranked end,
        case when answer ->> 'answer' = 'other-one' then ranked else other end, answer ->> 'answer' = 'too-close');
  end loop;
  return ranked;
end $$;
comment on function public.save_ranking is
  'Ranks one city, country or past trip you have been to, or ranks it again. "place" counts from 1 among those with the same reaction. "answers" are the questions asked: [{ranking_id, answer: new-one, other-one or too-close}]. Leave out skips.';

create function public.move_ranking(ranking_id uuid, place integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  moved public.rankings;
  others uuid[];
  beside public.reaction;
begin
  perform 1 from public.users where id = me for update;
  select * into moved from public.rankings as r where r.id = move_ranking.ranking_id and r.user_id = me;
  if not found then
    raise exception 'not found' using errcode = '42501';
  end if;
  if place is null or place < 1 then
    raise exception 'say where it goes' using errcode = '22023';
  end if;
  others := array(select r.id from public.rankings as r
    where r.user_id = me and r.kind = moved.kind and r.id <> moved.id order by r.position);
  -- It takes the reaction of the row it lands on, so the scores still run in order.
  select r.reaction into beside from public.rankings as r
    where r.id = others[least(place, cardinality(others))];
  update public.rankings as r set reaction = coalesce(beside, moved.reaction) where r.id = moved.id;
  perform private.renumber(me, moved.kind, others[:place - 1] || moved.id || others[place:]);
end $$;
comment on function public.move_ranking is 'Dragging a row to another place in the whole list, counting from 1.';

-- Closes the gap when a ranking goes.
create function private.renumber_after_removal() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.users where id = old.user_id) then
    perform private.renumber(old.user_id, old.kind);
  end if;
  return null;
end $$;
create trigger renumber_after_removal after delete on public.rankings
  for each row execute function private.renumber_after_removal();

-- A place no longer on someone's globe can't stay in their order. This waits for the end of the
-- step, because correcting a trip takes its cities out and puts them back.
create function private.drop_unvisited() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.rankings as r
    where r.user_id = old.user_id and r.city_id = old.city_id
      and not exists (select 1 from public.visits as v where v.user_id = old.user_id and v.city_id = old.city_id);
  delete from public.rankings as r
    where r.user_id = old.user_id
      and r.country_code = (select c.country_code from public.cities as c where c.id = old.city_id)
      and not exists (
        select 1 from public.visits as v join public.cities as c on c.id = v.city_id
        where v.user_id = old.user_id and c.country_code = r.country_code);
  return null;
end $$;
create constraint trigger drop_unvisited after delete or update of city_id on public.visits
  deferrable initially deferred for each row execute function private.drop_unvisited();

-- Rule 15 again: a score for a place someone may still be in would give away that they are there.
-- Positions are counted afresh, so a gap doesn't give it away either.
create or replace view public.shared_rankings with (security_barrier) as
  select r.user_id, r.kind, r.country_code, r.city_id, r.reaction,
         row_number() over (partition by r.user_id, r.kind order by r.position)::integer as position, r.score
  from public.rankings as r
  where r.kind <> 'trip' and r.user_id in (select private.visible_globe_ids())
    and exists (
      select 1 from public.visits as v join public.cities as c on c.id = v.city_id
      where v.user_id = r.user_id and (v.city_id = r.city_id or c.country_code = r.country_code)
        and (v.is_over or v.over_on <= (now() - interval '12 hours')::date));

create function public.get_board(measure text, audience text, after integer default 0)
returns table (place integer, user_id uuid, name text, username text, photo_path text, value integer, is_me boolean)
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
      select g.user_id, coalesce(case measure when 'cities' then g.cities when 'countries' then g.countries
        when 'days-away' then g.days_away else g.flights end, 0) as value
      from private.globe_counts(people, audience = 'everyone') as g
      where g.user_id in (select private.visible_globe_ids())
        and g.user_id not in (select h.hidden_id from public.board_hides as h where h.user_id = me)
    ), placed as (
      -- People with the same number share a place.
      select c.user_id, c.value, rank() over (order by c.value desc)::integer as place,
             row_number() over (order by c.value desc, u.username, u.id) as line,
             u.name, u.username, u.photo_path
      from counted as c join public.users as u on u.id = c.user_id
    )
    select p.place, p.user_id, p.name, p.username, p.photo_path, p.value, p.user_id = me
    from placed as p
    where (p.line > after and p.line <= after + 50) or p.user_id = me
    order by p.line;
end $$;
comment on function public.get_board is
  'Fifty rows after the first "after", and always your own row if you are on the board. Measures: cities, countries, days-away, flights. Audiences: friends, everyone.';

revoke execute on function private.renumber, private.renumber_after_removal, private.drop_unvisited from public;
grant execute on function private.renumber, private.renumber_after_removal, private.drop_unvisited to service_role;
revoke execute on function public.save_ranking, public.move_ranking, public.get_board from public, anon;
grant execute on function public.save_ranking, public.move_ranking, public.get_board to authenticated;
