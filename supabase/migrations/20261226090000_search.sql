-- Search (B11 in docs/phase-1.md, PRD R7): places, people and clips by name, with typo tolerance.
-- Nothing here reads money, bookings or creator earnings (PRD rule 1).

create extension if not exists pg_trgm with schema extensions;
create extension if not exists unaccent with schema extensions;

-- "São Jorge" and "sao jorge" are the same search. Postgres only indexes a function that promises
-- never to change its answer, and unaccent doesn't promise that by itself, so this does.
create function private.plain(words text) returns text
language sql immutable parallel safe set search_path = '' as $$
  select lower(extensions.unaccent('extensions.unaccent', words));
$$;
revoke execute on function private.plain from public;
grant execute on function private.plain to authenticated, service_role;

create index cities_search on public.cities using gin (private.plain(name) extensions.gin_trgm_ops);
create index places_search on public.places using gin (private.plain(name) extensions.gin_trgm_ops);

-- What to look for: two letters match the start of a name, three or more match anywhere in it.
-- Null means too short or too long to search.
create function private.search_pattern(query text) returns text
language sql immutable set search_path = '' as $$
  select case
    when char_length(q) between 3 and 80 then '%' || escaped || '%'
    when char_length(q) = 2 then escaped || '%'
  end
  from (select q, regexp_replace(q, '([\\%_])', '\\\1', 'g') as escaped
        from (select btrim(private.plain(query)) as q) as a) as b;
$$;
revoke execute on function private.search_pattern from public;
grant execute on function private.search_pattern to authenticated, service_role;

create function public.search_places(query text) returns table (city_id integer, place_id uuid)
language plpgsql stable security definer set search_path = '' as $$
declare
  pattern text := private.search_pattern(query);
  words text := btrim(private.plain(query));
begin
  if auth.uid() is null or pattern is null then
    return;
  end if;
  return query
    with towns as materialized (
      select c.id, private.plain(c.name) as name from public.cities as c where private.plain(c.name) like pattern
    ), busy as materialized (
      select distinct p.city_id as id from public.places as p where p.city_id in (select t.id from towns as t)
    )
    select f.city_id, f.place_id from (
      -- Many towns share a name. The ones we have places for come first.
      select t.id as city_id, null::uuid as place_id, t.name, 0 as is_place,
             case when t.id in (select b.id from busy as b) then 1 else 0 end::real as weight
        from towns as t
      union all
      select p.city_id, p.id, private.plain(p.name), 1, coalesce(p.confidence, 0)
        from public.places as p
        where private.plain(p.name) like pattern and not p.is_closed
          and (p.kind <> 'nightlife' or private.is_adult())
    ) as f
    order by
      case when f.name = words then 0 when starts_with(f.name, words) then 1
           when strpos(f.name, ' ' || words) > 0 then 2 else 3 end,
      f.is_place, f.weight desc, char_length(f.name), f.name, f.place_id, f.city_id
    limit 20;
end $$;
comment on function public.search_places is 'Cities and places whose name has these words, best first. A city has no place_id.';

create function public.search_people(query text)
returns table (id uuid, name text, username text, photo_path text)
language plpgsql stable security definer set search_path = '' as $$
declare
  pattern text := private.search_pattern(query);
  words text := btrim(private.plain(query));
begin
  if auth.uid() is null or pattern is null then
    return;
  end if;
  return query
    select u.id, u.name, u.username, u.photo_path from public.users as u
    where u.id <> auth.uid()
      and u.id not in (select private.blocked_ids())
      -- Rule 23: nobody can page through strangers, so a stranger is found only by their whole username.
      and (u.username = ltrim(words, '@')
        or (u.id in (select private.visible_person_ids())
          and (private.plain(u.name) like pattern or u.username like pattern)))
    order by u.username = ltrim(words, '@') desc, u.name, u.id
    limit 20;
end $$;
comment on function public.search_people is
  'People you have a link to, by part of their name or username. Anyone else only by their exact username.';

-- Runs as the person asking, so the access rules on clips decide what they can find.
create function public.search_clips(query text) returns setof uuid
language sql stable set search_path = '' as $$
  select c.id
  from public.clips as c
  join public.cities as t on t.id = c.city_id
  where c.status = 'live'
    and (private.plain(c.caption) like private.search_pattern(query)
      or private.plain(t.name) like private.search_pattern(query)
      or exists (
        select 1 from public.clip_places as cp join public.places as p on p.id = cp.place_id
        where cp.clip_id = c.id and private.plain(p.name) like private.search_pattern(query)))
  order by c.like_count desc, c.published_at desc, c.id
  limit 20;
$$;
comment on function public.search_clips is 'Live clips by caption, city or place, most liked first.';

create function public.search_missed(query text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  words text := btrim(private.plain(query));
  best text;
begin
  if auth.uid() is null or words is null or char_length(words) not between 3 and 80 then
    return null;
  end if;
  with towns as materialized (
    select c.id, c.name from public.cities as c where private.plain(c.name) operator(extensions.%) words
  ), busy as materialized (
    select distinct p.city_id as id from public.places as p where p.city_id in (select t.id from towns as t)
  )
  select f.name into best from (
    select t.name, extensions.similarity(private.plain(t.name), words) as alike, 0 as is_place,
           t.id in (select b.id from busy as b) as has_places
      from towns as t
    union all
    select p.name, extensions.similarity(private.plain(p.name), words), 1, true
      from public.places as p
      where private.plain(p.name) operator(extensions.%) words and not p.is_closed
        and (p.kind <> 'nightlife' or private.is_adult())
  ) as f
  where f.alike >= 0.4
  order by f.has_places and f.alike >= 0.5 desc, f.alike desc, f.is_place, f.name
  limit 1;
  -- Kept without who searched. Anything that looks like an email or phone number is not kept.
  if best is null and words !~ '@|(\d.*){5}'
     and (exists (select 1 from public.search_misses as m where m.query = words)
       or (select count(*) from public.search_misses) < 20000) then
    insert into public.search_misses as m (query) values (words)
      on conflict on constraint search_misses_pkey do update set times = m.times + 1, last_at = now();
  end if;
  return best;
end $$;
comment on function public.search_missed is
  'For a search that found nothing: the name it was probably meant to be, or null. Then it is counted for the shorts topic picker.';

revoke execute on function public.search_places, public.search_people, public.search_clips, public.search_missed
  from public, anon;
grant execute on function public.search_places, public.search_people, public.search_clips, public.search_missed
  to authenticated;
