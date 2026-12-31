-- Screen 11.12: under 18, a place from clips the group liked still has a line when it is 18+. The line
-- says who liked it and nothing else.

create function public.get_hidden_trip_likes(trip_id uuid) returns table (liked_by uuid[])
language sql stable security definer set search_path = '' as $$
  select array_agg(distinct i.user_id order by i.user_id) as liked_by
  from public.trips as t
  join public.trip_members as m on m.trip_id = t.id
  join public.interactions as i on i.user_id = m.user_id and i.liked_at is not null
  join public.clips as c on c.id = i.clip_id and c.city_id = t.city_id and c.status = 'live'
  join public.clip_places as cp on cp.clip_id = c.id
  join public.places as p on p.id = cp.place_id and p.kind = 'nightlife' and not p.is_closed
  where t.id = get_hidden_trip_likes.trip_id and t.id in (select private.my_trip_ids())
    and not private.is_adult()
  group by p.id
  -- Never by the place, so not even the order says which one it is.
  order by count(distinct i.user_id) desc, liked_by;
$$;
comment on function public.get_hidden_trip_likes is
  'Under 18 only: one row for each 18+ place in clips the trip liked, with who liked it. It never says which place or clip. Adults get those from get_trip_likes.';

revoke execute on function public.get_hidden_trip_likes from public, anon;
grant execute on function public.get_hidden_trip_likes to authenticated;
