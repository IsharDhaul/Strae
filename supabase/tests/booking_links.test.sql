-- Booking links (B14): who gets one, what a tap saves, and that nothing else can read any of it.

begin;
set local client_min_messages = warning;
create extension if not exists pgtap with schema extensions;
select plan(38);

-- Sets the sample data aside. The rollback at the end puts it back.
truncate users, cities, places, clips, config cascade;
delete from auth.users;

create function pg_temp.person(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000014' || lpad(n::text, 2, '0'))::uuid;
$$;
create function pg_temp.be(who text, n int default null) returns void language sql as $$
  select set_config('role', who, true),
         set_config('request.jwt.claims', case when n is null then '' else json_build_object('sub', pg_temp.person(n), 'role', who)::text end, true);
$$;
create function pg_temp.trip(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000014d' || n)::uuid;
$$;
create function pg_temp.place(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000014b' || n)::uuid;
$$;
create function pg_temp.link(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000014a' || n)::uuid;
$$;
create function pg_temp.item(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000014e' || n)::uuid;
$$;
-- The links someone gets, as the last digit of each.
create function pg_temp.links(n int, trip int, place int default null) returns text language sql as $$
  select string_agg(right(link_id::text, 1), ',') from public.get_booking_links(pg_temp.person(n), pg_temp.trip(trip), pg_temp.place(place));
$$;

-- Person 1 is an adult, 2 is 17, and 3 is an adult on no trip.
insert into auth.users (id, email) select pg_temp.person(n), 'booking' || n || '@example.com' from generate_series(1, 3) as n;
insert into users (id, name, username, birth_date, sign_up_method)
  select pg_temp.person(n), 'Booking ' || n, 'booking_' || n,
         case when n = 2 then (current_date - interval '17 years')::date else '1999-01-01' end, 'email'
  from generate_series(1, 3) as n;
insert into cities (id, name, country_code, country, latitude, longitude) values (900000001, 'Testville', 'PT', 'Portugal', 38.7, -9.1);
insert into places (id, name, kind, city_id, latitude, longitude, is_closed)
  select pg_temp.place(n), 'Place ' || n, 'sight', 900000001, 38.7, -9.1, n = 4 from generate_series(1, 6) as n;
-- Trip 1 has a finished plan, and trip 2 doesn't yet.
insert into trips (id, owner_id, name, city_id, starts_on, ends_on, plan_checked_at) values
  (pg_temp.trip(1), pg_temp.person(1), 'Planned', 900000001, current_date + 5, current_date + 6, now()),
  (pg_temp.trip(2), pg_temp.person(1), 'Not yet', 900000001, current_date + 5, current_date + 6, null);
insert into trip_members (trip_id, user_id) values (pg_temp.trip(1), pg_temp.person(2));
insert into trip_items (id, trip_id, place_id, day, starts_at, ends_at, reason)
  select pg_temp.item(n), pg_temp.trip(1), pg_temp.place(n), current_date + 5, make_time(8 + n, 0, 0), make_time(9 + n, 0, 0), 'x' from generate_series(1, 5) as n;
insert into trip_items (id, trip_id, place_id, day, starts_at, ends_at, reason)
  values (pg_temp.item(6), pg_temp.trip(2), pg_temp.place(1), current_date + 5, '09:00', '10:00', 'x');

-- 1 and 2 are for place 1. 3 waits for a check, 4 is for a closed place, 5 isn't sold now, 6 was turned down.
insert into finance.booking_options (id, place_id, partner, product_id, title, url, tracked_url, price_amount, price_currency, price_checked_at, status, checked_at, is_available)
  select pg_temp.link(n), pg_temp.place(case n when 2 then 1 when 6 then 2 else n end), case n when 1 then 'getyourguide' else 'viator' end, 'P' || n, 'Tour ' || n,
    case n when 1 then 'https://www.getyourguide.com/tour-1' else 'https://www.viator.com/tours/' || n end,
    case n when 2 then 'https://www.viator.com/tours/2?pid=x' end,
    case when n in (1, 2) then 20 end, case when n in (1, 2) then 'EUR' end,
    case n when 1 then now() - interval '2 hours' when 2 then now() - interval '30 minutes' end,
    case n when 3 then 'suggested' when 6 then 'rejected' else 'approved' end, case when n <> 3 then now() end, n <> 5
  from generate_series(1, 6) as n;

-- ---------- The switches ----------

select is(pg_temp.links(1, 1), null, 'with no switch set there are no links');
insert into config (key, value) values ('booking_links', 'false');
select is(pg_temp.links(1, 1), null, 'nor with it off');
update config set value = 'true' where key = 'booking_links';

-- ---------- Who gets one ----------

select pg_temp.be('service_role');
select results_eq('select spot_id, link_id, partner, url, is_tracked from get_booking_links(pg_temp.person(1), pg_temp.trip(1))',
  $$ values (pg_temp.item(1), pg_temp.link(2), 'viator', 'https://www.viator.com/tours/2', false),
            (pg_temp.item(1), pg_temp.link(1), 'getyourguide', 'https://www.getyourguide.com/tour-1', false) $$,
  'an adult gets the checked links of each stop, Viator first, as ordinary links');
select results_eq('select price_amount::int, price_currency, price_checked_on is not null from get_booking_links(pg_temp.person(1), pg_temp.trip(1))',
  $$ values (20, 'EUR', true), (null, null, false) $$, 'with the price, unless it is too old');
select is(pg_temp.links(1, null, 1), '2,1', 'and those of a place');
select is((select spot_id from get_booking_links(pg_temp.person(1), null, pg_temp.place(1)) limit 1), pg_temp.place(1), 'named by the place');
select is(pg_temp.links(2, 1), null, 'someone who is 17 gets none on a trip');
select is(pg_temp.links(2, null, 1), null, 'nor on a place');
select is(pg_temp.links(3, 1), null, 'nor does someone who is not on the trip');
select is(pg_temp.links(1, 2), null, 'nor anyone before the plan is final');
select is(pg_temp.links(1, null, 2), null, 'a match that was turned down is never shown');
select is(pg_temp.links(1, null, 3), null, 'nor one nobody has checked');
select is(pg_temp.links(1, null, 4), null, 'nor one for a place that closed');
select is(pg_temp.links(1, null, 5), null, 'nor one the partner does not sell now');

-- ---------- Tracking ----------

select pg_temp.be('postgres');
insert into config (key, value) values ('booking_tracked_partners', '["viator", "getyourguide"]'), ('booking_price_hours', '24');
select results_eq('select url, is_tracked, price_amount::int from get_booking_links(pg_temp.person(1), null, pg_temp.place(1))',
  $$ values ('https://www.viator.com/tours/2?pid=x', true, 20), ('https://www.getyourguide.com/tour-1', false, 20) $$,
  'with tracking on, a link that can earn does and says so, and one that can''t stays ordinary');
update config set value = '["getyourguide"]' where key = 'booking_tracked_partners';
select is((select bool_or(is_tracked) from get_booking_links(pg_temp.person(1), null, pg_temp.place(1))), false, 'each partner has its own switch');

-- ---------- Taps ----------

select pg_temp.be('service_role');
select lives_ok('select save_booking_tap(pg_temp.person(1), pg_temp.link(2), pg_temp.item(1))', 'a tap on a stop is saved');
select lives_ok('select save_booking_tap(pg_temp.person(3), pg_temp.link(1))', 'and one on a place');
select throws_ok('select save_booking_tap(pg_temp.person(2), pg_temp.link(2), pg_temp.item(1))', 'P0002', 'not found', 'but not from someone who is 17');
select throws_ok('select save_booking_tap(pg_temp.person(3), pg_temp.link(2), pg_temp.item(1))', 'P0002', 'not found', 'or for a trip they are not on');
select throws_ok('select save_booking_tap(pg_temp.person(1), pg_temp.link(2), pg_temp.item(2))', 'P0002', 'not found', 'or for a stop at another place');
select throws_ok('select save_booking_tap(pg_temp.person(1), pg_temp.link(3))', 'P0002', 'not found', 'or on a link nobody has checked');
select pg_temp.be('postgres');
select results_eq('select user_id, option_id, place_id, trip_item_id, partner, was_tracked from finance.booking_clicks order by partner desc',
  $$ values (pg_temp.person(1), pg_temp.link(2), pg_temp.place(1), pg_temp.item(1), 'viator', false),
            (pg_temp.person(3), pg_temp.link(1), pg_temp.place(1), null::uuid, 'getyourguide', false) $$,
  'with who, where and which partner');
select pg_temp.be('authenticated', 1);
select is(export_my_data() -> 'booking_links_opened' -> 0 ->> 'place', 'Place 1', 'it is in the copy of their data');
select is(jsonb_array_length(export_my_data() -> 'booking_links_opened'), 1, 'and nobody else''s is');
select pg_temp.be('postgres');
delete from auth.users where id = pg_temp.person(3);
select is((select count(*)::int from finance.booking_clicks), 1, 'and it goes with their account');

-- ---------- Nothing else can read it ----------

select is_empty($$ select r, s from unnest(array['anon', 'authenticated', 'service_role']) as r, unnest(array['usage', 'create']) as s
  where has_schema_privilege(r, 'finance', s) $$, 'nobody can open the schema, not even our own server');
select is_empty($$ select r, c.relname from unnest(array['anon', 'authenticated', 'service_role']) as r, pg_class as c
  where c.relnamespace = 'finance'::regnamespace and c.relkind in ('r', 'v') and has_table_privilege(r, c.oid, 'select, insert, update, delete') $$,
  'or any table in it');
select is_empty($$ select relname from pg_class where relnamespace = 'finance'::regnamespace and relkind = 'r' and not relrowsecurity $$,
  'every table has row-level security');
-- Ranking and the planner run as our server, so this list is what keeps them out. Adding to it is a
-- decision about PRD rule 1, not a chore.
select is(string_agg(p.proname, ', ' order by p.proname), 'export_my_data, get_booking_links, save_booking_tap', 'only these functions reach into it')
  from pg_proc as p where p.pronamespace <> 'finance'::regnamespace and p.prosrc ~ 'finance\.';
select is_empty($$ select viewname from pg_views where schemaname <> 'finance' and definition ~ 'finance\.' $$, 'and no view does');
select is_empty($$ select r, f from unnest(array['anon', 'authenticated']) as r,
    unnest(array['public.get_booking_links(uuid, uuid, uuid)', 'public.save_booking_tap(uuid, uuid, uuid)']) as f
  where has_function_privilege(r, f, 'execute') $$, 'an app can''t call them itself');

-- ---------- Links that can't be right ----------

select throws_ok(format($$ insert into finance.booking_options (place_id, partner, product_id, title, url) values (%L, 'viator', 'X', 'x', %L) $$, pg_temp.place(6), url),
    '23514', null, what)
  from (values ('https://www.viator.com/tours/1?pid=x', 'an ordinary link can''t carry tracking'),
    ('https://www.getyourguide.com/1', 'a link goes to the partner it names'),
    ('https://www.viator.com.example.com/1', 'and not to a site that looks like it')) as t (url, what);
select throws_ok($$ update finance.booking_options set tracked_url = 'https://example.com/?pid=x' where product_id = 'P2' $$, '23514', null, 'nor does a tracked one');
select throws_ok($$ update finance.booking_options set status = 'approved', checked_at = now(), place_id = pg_temp.place(1) where product_id = 'P3' $$,
  '23505', null, 'a place shows one link from each partner');
select throws_ok($$ update finance.booking_options set status = 'approved' where product_id = 'P3' $$, '23514', null, 'an approved match says when it was checked');

select * from finish();
rollback;
