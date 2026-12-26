-- The boards' second line and counts, and friends' recent activity (B3, B7).

begin;
set local client_min_messages = warning;
create extension if not exists pgtap with schema extensions;
select plan(12);

-- Sets the sample data aside. The rollback at the end puts it back.
truncate users, cities, places, clips cascade;
delete from auth.users;

create function pg_temp.person(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000015' || lpad(n::text, 2, '0'))::uuid;
$$;
create function pg_temp.sign_in(n int) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', pg_temp.person(n), 'role', 'authenticated')::text, true);
$$;
create function pg_temp.be_server() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.activity() returns text language sql as $$
  select string_agg(username || ' ' || did || ' ' || city_id - 900000000, ', ' order by ordinality)
  from get_friend_activity() with ordinality;
$$;

-- 1 looks. 2 and 3 are friends. 4 is a friend who shares with nobody. 5 chose Everyone and is a stranger.
insert into auth.users (id, email) select pg_temp.person(n), 'details' || n || '@example.com' from generate_series(1, 5) as n;
insert into users (id, name, username, birth_date, sign_up_method, visibility)
  select pg_temp.person(n), 'P' || n, 'det_' || n, '1999-01-01', 'email',
         case n when 4 then 'only-me' when 5 then 'everyone' else 'friends' end::visibility
  from generate_series(1, 5) as n;
insert into friendships (requester_id, addressee_id, status) values
  (pg_temp.person(1), pg_temp.person(2), 'accepted'), (pg_temp.person(3), pg_temp.person(1), 'accepted'),
  (pg_temp.person(1), pg_temp.person(4), 'accepted'), (pg_temp.person(5), pg_temp.person(1), 'requested');
insert into cities (id, name, country_code, country, latitude, longitude)
  select 900000000 + n, 'City ' || n, case when n < 4 then 'PT' else 'JP' end, 'x', 1, n from generate_series(1, 6) as n;
insert into past_trips (id, user_id, name, added_from, starts_on, ends_on) values
  ('00000000-0000-4000-8000-0000000015d1', pg_temp.person(2), 'Over', 'strae', current_date - 20, current_date - 10),
  ('00000000-0000-4000-8000-0000000015d2', pg_temp.person(3), 'Still there', 'strae', current_date - 2, current_date + 2),
  ('00000000-0000-4000-8000-0000000015d3', pg_temp.person(4), 'Private', 'strae', current_date - 20, current_date - 10),
  ('00000000-0000-4000-8000-0000000015d5', pg_temp.person(5), 'Only asked', 'strae', current_date - 20, current_date - 10),
  ('00000000-0000-4000-8000-0000000015d4', pg_temp.person(2), 'Old', 'by-hand', null, null);
insert into visits (user_id, past_trip_id, city_id, days, source, is_over, over_on) values
  (pg_temp.person(2), '00000000-0000-4000-8000-0000000015d1', 900000001, 11, 'strae', true, current_date - 9),
  (pg_temp.person(3), '00000000-0000-4000-8000-0000000015d2', 900000002, 5, 'strae', false, current_date + 3),
  (pg_temp.person(4), '00000000-0000-4000-8000-0000000015d3', 900000003, 11, 'strae', true, current_date - 9),
  (pg_temp.person(2), '00000000-0000-4000-8000-0000000015d4', 900000004, null, 'by-hand', true, null),
  (pg_temp.person(5), '00000000-0000-4000-8000-0000000015d5', 900000006, 11, 'strae', true, current_date - 9),
  (pg_temp.person(1), null, 900000001, 3, 'by-hand', true, null);

-- ---------- Boards ----------

select pg_temp.sign_in(1);
select results_eq($$ select username, value, countries, days_away, line, behind, people_count from get_board('cities', 'friends') $$,
  $$ values ('det_2', 2, 2, 11, 1, 2, 3), ('det_1', 1, 1, 3, 2, 1, 3), ('det_3', 0, 0, null, 3, 0, 3) $$,
  'each row has its second line, and how many are behind it');
select results_eq($$ select username, behind from get_board('countries', 'friends') where is_me $$,
  $$ values ('det_1', 1) $$, 'behind follows the measure');
select pg_temp.be_server();
insert into visits (user_id, city_id, days, source, is_over) values (pg_temp.person(1), 900000005, 1, 'by-hand', true);
select pg_temp.sign_in(1);
select results_eq($$ select username, place, behind from get_board('cities', 'friends') where place = 1 $$,
  $$ values ('det_1', 1, 1), ('det_2', 1, 1) $$, 'people level with you are not behind you');
select is((select count(*)::int from get_board('cities', 'friends', 50)), 1, 'past the end, only your own row');
select is((select line from get_board('cities', 'friends', 50)), 1, 'and its line says it is not from that page');

-- ---------- Friends' activity ----------

select is(pg_temp.activity(), 'det_2 finished-trip 1', 'a finished Strae trip, but no trip still going, private, added by hand, or of someone who only asked');
select pg_temp.sign_in(2);
select save_ranking('loved', 1, city_id => 900000004);
select pg_temp.sign_in(3);
select save_ranking('loved', 1, city_id => 900000002);
select pg_temp.sign_in(1);
select is(pg_temp.activity(), 'det_2 ranked-city 4, det_2 finished-trip 1', 'a first ranking, newest first, but not of a city they may still be in');
select pg_temp.be_server();
update rankings set ranked_at = now() - interval '1 year' where user_id = pg_temp.person(2);
select pg_temp.sign_in(2);
select save_ranking('fine', 1, city_id => 900000004);
select pg_temp.sign_in(1);
select is(pg_temp.activity(), 'det_2 finished-trip 1, det_2 ranked-city 4', 'ranking it again is not news');
select ok(not exists (select 1 from information_schema.routines as r join information_schema.parameters as p using (specific_name)
  where r.routine_name = 'get_friend_activity' and p.data_type ~ 'date|time'), 'and it never sends a date');
select pg_temp.be_server();
insert into blocks (blocker_id, blocked_id) values (pg_temp.person(2), pg_temp.person(1));
select pg_temp.sign_in(1);
select is(pg_temp.activity(), null, 'nor is someone who blocked you');
select set_config('role', 'anon', true);
select throws_ok('select * from get_friend_activity()', '42501', 'permission denied for function get_friend_activity', 'signed out: nothing');
select throws_ok($$ select * from get_board('cities', 'friends') $$, '42501', 'permission denied for function get_board', 'nor a board');

select * from finish();
rollback;
