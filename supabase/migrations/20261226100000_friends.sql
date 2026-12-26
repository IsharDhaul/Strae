-- The server side of friends (B4 in docs/phase-1.md, PRD R36 and R37). Requests, follows and blocks
-- are already kept by the access rules on their tables. This adds the counts a friend may see, and
-- finding friends from contacts.

-- Counts for a set of people. The caller decides whose may be asked for. Other people's leave out
-- anywhere they may still be (PRD rule 15). "since_joining" leaves out trips from before.
create function private.globe_counts(people uuid[], since_joining boolean)
returns table (user_id uuid, cities integer, countries integer, days_away integer, flights integer)
language sql stable security definer set search_path = '' as $$
  select p.id, count(distinct v.city_id)::integer, count(distinct c.country_code)::integer,
         sum(v.days)::integer, count(*) filter (where v.travel_mode = 'plane')::integer
  from unnest(people) as p (id)
  left join public.visits as v on v.user_id = p.id
    and (v.user_id = auth.uid() or v.is_over or v.over_on <= (now() - interval '12 hours')::date)
    and not (since_joining and v.before_joining)
  left join public.cities as c on c.id = v.city_id
  group by p.id;
$$;
revoke execute on function private.globe_counts from public;
grant execute on function private.globe_counts to service_role;

create function public.get_globe_counts(person_id uuid)
returns table (cities integer, countries integer, days_away integer)
language sql stable security definer set search_path = '' as $$
  select g.cities, g.countries, g.days_away
  from private.globe_counts(array[person_id], false) as g
  where person_id in (select private.visible_globe_ids());
$$;
comment on function public.get_globe_counts is
  'A person''s counts, or no row when their setting hides them. Days away is null when none are known. Miles are personal, so they are not here.';

-- How many numbers each person has looked up today, so nobody can try every number there is.
create table public.contact_lookups (
  user_id uuid not null references public.users on delete cascade,
  day date not null default current_date,
  numbers integer not null,
  primary key (user_id, day)
);
comment on table public.contact_lookups is 'Only how many numbers, never which.';
alter table public.contact_lookups enable row level security;
revoke all on public.contact_lookups from anon, authenticated;
grant all on public.contact_lookups to service_role;

create function public.match_contacts(phone_hashes text[])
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
    where u.phone_verified_at is not null and u.id <> me
      and u.id not in (select private.blocked_ids())
      -- Supabase keeps the number without its plus sign.
      and encode(sha256(convert_to('+' || ltrim(login.phone, '+'), 'UTF8')), 'hex') = any (phone_hashes)
    order by u.name, u.id;
end $$;
comment on function public.match_contacts is
  'People whose confirmed number is in your contacts. Send the SHA-256, in lowercase hex, of each number with its country code, like +12025550104. None are kept.';

revoke execute on function public.get_globe_counts, public.match_contacts from public, anon;
grant execute on function public.get_globe_counts, public.match_contacts to authenticated;
