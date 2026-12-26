-- What search, place pages and other people's pages still needed (B4 and B11 in docs/phase-1.md).
-- Each function gives numbers or months where the rows behind them are private.

-- ---------- Search inside one city ----------

-- As before, plus the city. Postgres would keep the old ones beside the new, so they go first.
drop function public.search_places(text);
create function public.search_places(query text, in_city integer default null) returns table (city_id integer, place_id uuid)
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
      select c.id, private.plain(c.name) as name from public.cities as c
      where in_city is null and private.plain(c.name) like pattern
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
          and (in_city is null or p.city_id = in_city)
          and (p.kind <> 'nightlife' or private.is_adult())
    ) as f
    order by
      case when f.name = words then 0 when starts_with(f.name, words) then 1
           when strpos(f.name, ' ' || words) > 0 then 2 else 3 end,
      f.is_place, f.weight desc, char_length(f.name), f.name, f.place_id, f.city_id
    limit 20;
end $$;
comment on function public.search_places is
  'Cities and places whose name has these words, best first. A city has no place_id. With in_city, only places there.';

drop function public.search_clips(text);
-- Runs as the person asking, so the access rules on clips decide what they can find.
create function public.search_clips(query text, in_city integer default null) returns setof uuid
language sql stable set search_path = '' as $$
  select c.id
  from public.clips as c
  join public.cities as t on t.id = c.city_id
  where c.status = 'live' and (in_city is null or c.city_id = in_city)
    and (private.plain(c.caption) like private.search_pattern(query)
      or private.plain(t.name) like private.search_pattern(query)
      or exists (
        select 1 from public.clip_places as cp join public.places as p on p.id = cp.place_id
        where cp.clip_id = c.id and private.plain(p.name) like private.search_pattern(query)))
  order by c.like_count desc, c.published_at desc, c.id
  limit 20;
$$;
comment on function public.search_clips is 'Live clips by caption, city or place, most liked first. With in_city, only clips there.';

-- ---------- Want to go, in numbers ----------

create function public.get_saved_count(city_id integer default null, place_id uuid default null, country_code text default null)
returns integer
language sql stable security definer set search_path = '' as $$
  select count(distinct w.user_id)::integer
  from public.want_to as w
  left join public.places as p on p.id = w.place_id
  left join public.cities as c on c.id = coalesce(w.city_id, p.city_id)
  where auth.uid() is not null
    and num_nonnulls(get_saved_count.city_id, get_saved_count.place_id, get_saved_count.country_code) = 1
    and (w.city_id = get_saved_count.city_id or w.place_id = get_saved_count.place_id
      or c.country_code = get_saved_count.country_code);
$$;
comment on function public.get_saved_count is
  'How many people have a city, a place, or anything in a country in Want to go. Never who.';

create index on public.want_to (created_at);
create function public.get_saved_this_week() returns table (city_id integer, place_id uuid, people integer)
language sql stable security definer set search_path = '' as $$
  select w.city_id, w.place_id, count(*)::integer
  from public.want_to as w
  left join public.places as p on p.id = w.place_id
  where auth.uid() is not null and w.created_at > now() - interval '7 days'
    and (p.id is null or (not p.is_closed and (p.kind <> 'nightlife' or private.is_adult())))
  group by w.city_id, w.place_id
  -- With fewer, someone could work out who it was.
  having count(*) >= 3
  order by count(*) desc, w.city_id, w.place_id
  limit 10;
$$;
comment on function public.get_saved_this_week is 'What most people added to Want to go in the last seven days. Never who.';

-- ---------- Other people ----------

create function public.get_person(person_id uuid) returns table (id uuid, name text, username text, photo_path text, joined_in text)
language sql stable security definer set search_path = '' as $$
  select u.id, u.name, u.username, u.photo_path, to_char(u.created_at at time zone 'utc', 'YYYY-MM')
  from public.users as u
  where u.id = person_id and auth.uid() is not null and u.id not in (select private.blocked_ids());
$$;
comment on function public.get_person is
  'The top of someone''s page. It takes an ID, which only a link to them or their exact username gives, so nobody can page through strangers (PRD rule 23).';

create function public.get_friends()
returns table (id uuid, name text, username text, photo_path text, cities integer, countries integer)
language sql stable security definer set search_path = '' as $$
  with friends as (
    select case when f.requester_id = auth.uid() then f.addressee_id else f.requester_id end as id
    from public.friendships as f
    where f.status = 'accepted' and auth.uid() in (f.requester_id, f.addressee_id)
  )
  select u.id, u.name, u.username, u.photo_path, g.cities, g.countries
  from friends as f
  join public.users as u on u.id = f.id
  left join private.globe_counts(array(select f.id from friends as f intersect select private.visible_globe_ids()), false) as g
    on g.user_id = u.id
  order by u.name, u.id;
$$;
comment on function public.get_friends is 'Your friends with their counts, which are empty when their setting hides them.';

create function public.get_friend_requests()
returns table (id uuid, name text, username text, photo_path text, knows uuid[])
language sql stable security definer set search_path = '' as $$
  with friends as (
    select case when f.requester_id = auth.uid() then f.addressee_id else f.requester_id end as id
    from public.friendships as f
    where f.status = 'accepted' and auth.uid() in (f.requester_id, f.addressee_id)
  )
  select u.id, u.name, u.username, u.photo_path,
    array(select mine.id from friends as mine
      join public.friendships as f on f.status = 'accepted'
        and (f.requester_id, f.addressee_id) in ((mine.id, u.id), (u.id, mine.id))
      order by f.accepted_at, mine.id)
  from public.friendships as asked
  join public.users as u on u.id = asked.requester_id
  where asked.addressee_id = auth.uid() and asked.status = 'requested'
  order by asked.created_at desc, u.id;
$$;
comment on function public.get_friend_requests is
  'Requests waiting for you, and which of your friends each person is also friends with. Only for people who asked you.';

create function public.get_creator(person_id uuid)
returns table (id uuid, name text, username text, photo_path text, has_creator_badge boolean, bio text, city_id integer,
  posting_since text, clip_count integer, place_count integer, follower_count integer, is_followed boolean)
language sql stable security definer set search_path = '' as $$
  with live as (
    select c.id, c.published_at from public.clips as c
    where c.uploader_id = person_id and c.status = 'live' and (not c.shows_nightlife or private.is_adult())
  )
  select u.id, u.name, u.username, u.photo_path, k.user_id is not null, k.bio, k.city_id,
    to_char(coalesce((select min(l.published_at) from live as l), k.signed_at, u.created_at) at time zone 'utc', 'YYYY-MM'),
    (select count(*) from live)::integer,
    (select count(distinct cp.place_id) from public.clip_places as cp join live as l on l.id = cp.clip_id
      join public.places as p on p.id = cp.place_id where p.kind <> 'nightlife' or private.is_adult())::integer,
    (select count(*) from public.follows as f where f.creator_id = u.id)::integer,
    exists (select 1 from public.follows as f where f.creator_id = u.id and f.user_id = auth.uid())
  from public.users as u
  left join public.creators as k on k.user_id = u.id
  where u.id = person_id and auth.uid() is not null and u.id not in (select private.blocked_ids());
$$;
comment on function public.get_creator is
  'A creator''s page, in numbers. Only signed creators have a bio and a city (PRD rule 20). Nothing about earnings (PRD rule 1).';

drop function public.search_people(text);
create function public.search_people(query text)
returns table (id uuid, name text, username text, photo_path text, clip_count integer, city_id integer)
language plpgsql stable security definer set search_path = '' as $$
declare
  pattern text := private.search_pattern(query);
  words text := btrim(private.plain(query));
begin
  if auth.uid() is null or pattern is null then
    return;
  end if;
  return query
    select u.id, u.name, u.username, u.photo_path,
      (select count(*) from public.clips as c where c.uploader_id = u.id and c.status = 'live'
        and (not c.shows_nightlife or private.is_adult()))::integer,
      k.city_id
    from public.users as u
    left join public.creators as k on k.user_id = u.id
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
  'People you have a link to, by part of their name or username. Anyone else only by their exact username. Only signed creators have a city.';

-- ---------- Credits on our own shorts ----------

create function public.get_short_credits(clip_ids uuid[])
returns table (clip_id uuid, footage jsonb, music text, has_ai_voice boolean)
language sql stable security definer set search_path = '' as $$
  select s.clip_id,
    (select coalesce(jsonb_agg(jsonb_build_object('author', f ->> 'author', 'url', f ->> 'url')), '[]')
      from jsonb_array_elements(s.footage) as f),
    s.music_credit, s.voice_id is not null
  from public.strae_shorts as s
  join public.clips as c on c.id = s.clip_id and c.status = 'live'
  where auth.uid() is not null and s.clip_id = any (clip_ids) and (not c.shows_nightlife or private.is_adult());
$$;
comment on function public.get_short_credits is
  'Who filmed the footage, the music, and whether the voice is AI. The shot list and facts stay on the server.';

revoke execute on function public.search_places, public.search_clips, public.search_people, public.get_saved_count,
  public.get_saved_this_week, public.get_person, public.get_friends, public.get_friend_requests, public.get_creator, public.get_short_credits
  from public, anon;
grant execute on function public.search_places, public.search_clips, public.search_people, public.get_saved_count,
  public.get_saved_this_week, public.get_person, public.get_friends, public.get_friend_requests, public.get_creator, public.get_short_credits
  to authenticated;
