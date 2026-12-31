-- What we agreed on December 26: budgets of nothing, being found by phone, dropping an idea, leaving
-- a trip you own, what a group liked, and reminders.

begin;
set local client_min_messages = warning;
create extension if not exists pgtap with schema extensions;
select plan(42);

-- Sets the sample data aside. The rollback at the end puts it back.
truncate users, cities, places, clips cascade;
delete from auth.users;

create function pg_temp.person(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000011' || lpad(n::text, 2, '0'))::uuid;
$$;
create function pg_temp.sign_in(n int) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', pg_temp.person(n), 'role', 'authenticated')::text, true);
$$;
create function pg_temp.be_server() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.trip() returns uuid language sql as $$ select '00000000-0000-4000-8000-0000000011d1'::uuid; $$;
create function pg_temp.place(n int) returns uuid language sql as $$ select ('00000000-0000-4000-8000-0000000011b' || n)::uuid; $$;
create function pg_temp.clip(n int) returns uuid language sql as $$ select ('00000000-0000-4000-8000-0000000011c' || n)::uuid; $$;
create function pg_temp.lines() returns text language sql security definer as $$
  select string_agg(right(user_id::text, 1) || ': ' || body, ', ' order by user_id, body) from public.notifications;
$$;

-- 1 owns the trip, 2 joined next, 3 is a contributor, 4 is 16, and 5 is a stranger.
insert into auth.users (id, email, phone, phone_confirmed_at)
  select pg_temp.person(n), 'call' || n || '@example.com', '1202555011' || n, now() from generate_series(1, 5) as n;
insert into users (id, name, username, birth_date, sign_up_method, phone_verified_at)
  select pg_temp.person(n), 'P' || n, 'call_' || n,
         case when n = 4 then (current_date - interval '16 years 6 months')::date else '1999-01-01' end, 'phone', now()
  from generate_series(1, 5) as n;
insert into cities (id, name, country_code, country, latitude, longitude) values
  (900000001, 'Testville', 'PT', 'Portugal', 1, 1), (900000002, 'Elsewhere', 'PT', 'Portugal', 2, 2);
insert into places (id, name, kind, city_id, latitude, longitude)
  select pg_temp.place(n), 'Place ' || n, 'sight', 900000001, 1, 1 from generate_series(1, 5) as n;
insert into trips (id, owner_id, name, city_id) values (pg_temp.trip(), pg_temp.person(1), 'Group', 900000001);
insert into trip_members (trip_id, user_id, joined_at, is_contributor) values
  (pg_temp.trip(), pg_temp.person(2), now() + interval '1 minute', false),
  (pg_temp.trip(), pg_temp.person(3), now() + interval '2 minutes', true),
  (pg_temp.trip(), pg_temp.person(4), now() + interval '3 minutes', false);

-- ---------- Budgets ----------

select pg_temp.sign_in(1);
select lives_ok($$ update trips set budget_amount = 0, budget_currency = 'USD' $$, 'a trip can cost nothing');
select throws_ok($$ update trips set budget_amount = -1 $$, '23514', null, 'but not less');
select lives_ok($$ update users set daily_budget_amount = 0, daily_budget_currency = 'USD' $$, 'neither can a day');
select throws_ok($$ update users set daily_budget_amount = -1 $$, '23514', null, 'be less than nothing');

-- ---------- Found by phone number ----------

create temp table numbers as
  select array_agg(encode(sha256(convert_to('+1202555011' || n, 'UTF8')), 'hex')) as hashes from generate_series(1, 5) as n;
select is((select string_agg(name, ' ' order by name) from match_contacts((select hashes from numbers))), 'P2 P3 P5',
  'adults start findable, and under 18 not');
select pg_temp.sign_in(5);
select lives_ok('update users set findable_by_phone = false', 'anyone can turn it off');
select pg_temp.sign_in(4);
select lives_ok('update users set findable_by_phone = true', 'and on');
select pg_temp.sign_in(1);
select is((select string_agg(name, ' ' order by name) from match_contacts((select hashes from numbers))), 'P2 P3 P4', 'and it is followed');
select throws_ok('select findable_by_phone from people', '42703', null, 'nobody else can see the setting');

-- ---------- Dropping an idea ----------

select pg_temp.be_server();
insert into trip_ideas (trip_id, place_id) select pg_temp.trip(), pg_temp.place(n) from generate_series(1, 2) as n;
create temp table ideas as select id, place_id from trip_ideas;
grant select on ideas to authenticated;
select pg_temp.sign_in(2);
select throws_ok(format('select remove_trip_idea(%L)', (select id from ideas where place_id = pg_temp.place(1))), '42501',
  'only the owner or a contributor can drop an idea', 'an ordinary member cannot drop a group idea');
select pg_temp.sign_in(5);
select throws_ok(format('select remove_trip_idea(%L)', (select id from ideas where place_id = pg_temp.place(1))), '42501', 'not found', 'nor can a stranger');
select pg_temp.sign_in(1);
select lives_ok(format('select remove_trip_idea(%L)', (select id from ideas where place_id = pg_temp.place(1))), 'the owner can');
select pg_temp.sign_in(3);
select lives_ok(format('select remove_trip_idea(%L)', (select id from ideas where place_id = pg_temp.place(2))), 'so can a contributor');
select is((select count(*)::int from trip_ideas), 0, 'and they are gone');

-- ---------- What the group liked ----------

select pg_temp.be_server();
insert into clips (id, source, uploader_id, status, city_id, confirmed_ownership_at, shows_nightlife,
    reviewed_at, duration_seconds, video_playback_id)
  select pg_temp.clip(n), 'user-upload', pg_temp.person(5), 'in-review', case when n = 3 then 900000002 else 900000001 end, now(), n = 2,
         now(), 10, 'play-' || n
  from generate_series(1, 4) as n;
insert into licenses (kind, clip_id, user_id, terms_version, proof_method)
  select 'upload', pg_temp.clip(n), pg_temp.person(5), 'v1', 'in-app' from generate_series(1, 3) as n;
update clips set status = 'live' where id <> pg_temp.clip(4);
insert into interactions (user_id, clip_id, liked_at) values
  (pg_temp.person(1), pg_temp.clip(1), now()), (pg_temp.person(2), pg_temp.clip(1), now()), (pg_temp.person(2), pg_temp.clip(2), now()),
  (pg_temp.person(1), pg_temp.clip(3), now()), (pg_temp.person(1), pg_temp.clip(4), now()), (pg_temp.person(5), pg_temp.clip(1), now()),
  (pg_temp.person(3), pg_temp.clip(1), null);
select pg_temp.sign_in(1);
select results_eq('select * from get_trip_likes(pg_temp.trip())',
  $$ values (pg_temp.clip(1), pg_temp.person(1)), (pg_temp.clip(1), pg_temp.person(2)), (pg_temp.clip(2), pg_temp.person(2)) $$,
  'live clips of the city that people on the trip liked, most liked first');
select pg_temp.sign_in(4);
select is((select count(*)::int from get_trip_likes(pg_temp.trip())), 2, 'under 18 never sees a nightlife clip');
select pg_temp.sign_in(5);
select is_empty('select * from get_trip_likes(pg_temp.trip())', 'and nobody outside the trip sees any');

select pg_temp.be_server();
update places set kind = 'nightlife' where id in (pg_temp.place(4), pg_temp.place(5));
-- 5 is in an ordinary clip and in a nightlife one, 4 only in a clip of another city.
insert into clip_places (clip_id, place_id) values
  (pg_temp.clip(1), pg_temp.place(3)), (pg_temp.clip(1), pg_temp.place(5)), (pg_temp.clip(2), pg_temp.place(5)),
  (pg_temp.clip(3), pg_temp.place(4));
insert into trips (id, owner_id, name, city_id)
  values ('00000000-0000-4000-8000-0000000011d2', pg_temp.person(1), 'Without 4', 900000001);
select pg_temp.sign_in(4);
select results_eq('select liked_by from get_hidden_trip_likes(pg_temp.trip())',
  $$ values (array[pg_temp.person(1), pg_temp.person(2)]) $$, 'under 18 learns who liked an 18+ place, once, and not which');
select is_empty($$ select * from get_hidden_trip_likes('00000000-0000-4000-8000-0000000011d2') $$, 'but only on their own trip');
select pg_temp.sign_in(1);
select is_empty('select * from get_hidden_trip_likes(pg_temp.trip())', 'an adult has nothing hidden');
select pg_temp.be_server();
select ok(not has_function_privilege('anon', 'public.get_hidden_trip_likes(uuid)', 'execute'), 'and signed out it is refused');
delete from trips where id = '00000000-0000-4000-8000-0000000011d2';
delete from clip_places;
update places set kind = 'sight' where kind = 'nightlife';

-- ---------- Reminders ----------

select pg_temp.sign_in(1);
select throws_ok('select nudge_voters(pg_temp.trip())', 'P0001', 'too many tries', 'nothing to remind anyone of');
select propose_places(pg_temp.trip(), array[pg_temp.place(1), pg_temp.place(2)]);
select pg_temp.sign_in(2);
select cast_vote(id, 'no') from trip_polls;
select pg_temp.sign_in(3);
select cast_vote(id, 'no') from trip_polls where place_id = pg_temp.place(1);
select pg_temp.be_server();
delete from notifications;
select pg_temp.sign_in(5);
select throws_ok('select nudge_voters(pg_temp.trip())', '42501', 'not found', 'a stranger cannot');
select pg_temp.sign_in(2);
select lives_ok('select nudge_voters(pg_temp.trip())', 'any member can send one');
select is(pg_temp.lines(), '3: P2 is waiting for your vote, 4: P2 is waiting for your vote', 'one line each, only to those with votes left');
select is((select count(*)::int from trip_polls where nudged_at is null), 0, 'and the votes say so');
select throws_ok('select nudge_voters(pg_temp.trip())', 'P0001', 'too many tries', 'once');
select pg_temp.sign_in(1);
select propose_places(pg_temp.trip(), array[pg_temp.place(3)]);
select pg_temp.sign_in(2);
select cast_vote(id, 'no') from trip_polls where place_id = pg_temp.place(3);
select pg_temp.sign_in(3);
select cast_vote(id, 'no') from trip_polls where place_id = pg_temp.place(3);
select pg_temp.be_server();
delete from notifications;
select pg_temp.sign_in(4);
select lives_ok('select nudge_voters(pg_temp.trip())', 'when only the asker is left');
select is(pg_temp.lines(), null, 'nobody gets one');
select is((select nudged_at from trip_polls where place_id = pg_temp.place(3)), null, 'and it is not used up');
select pg_temp.sign_in(3);
select lives_ok('select nudge_voters(pg_temp.trip())', 'a newer vote can have its own');
select is(pg_temp.lines(), '4: P3 is waiting for your vote', 'about that one alone');
select throws_ok('update trip_polls set nudged_at = null', '42501', null, 'the app cannot reset it');

-- ---------- Leaving ----------

select pg_temp.sign_in(5);
select throws_ok('select leave_trip(pg_temp.trip())', '42501', 'not found', 'a stranger has nothing to leave');
select pg_temp.sign_in(1);
select throws_ok('select leave_trip(pg_temp.trip(), pg_temp.person(5))', 'P0002', null, 'the next owner must be on the trip');
select throws_ok('select leave_trip(pg_temp.trip(), pg_temp.person(1))', 'P0002', null, 'and not the one leaving');
select leave_trip(pg_temp.trip(), pg_temp.person(3));
select is_empty('select 1 from trips', 'the owner is off the trip');
select pg_temp.sign_in(2);
select is((select owner_id from trips), pg_temp.person(3), 'and it went to the one they picked');
select leave_trip(pg_temp.trip(), pg_temp.person(2));
select pg_temp.sign_in(3);
select is((select owner_id from trips), pg_temp.person(3), 'someone else leaving cannot give it away');
select leave_trip(pg_temp.trip());
select pg_temp.sign_in(4);
select is((select owner_id from trips), pg_temp.person(4), 'with nobody picked it goes to whoever joined next');
select leave_trip(pg_temp.trip());
select pg_temp.be_server();
select is((select count(*)::int from trips), 0, 'and a trip with nobody left is deleted');
select set_config('role', 'anon', true);
select throws_ok('select leave_trip(gen_random_uuid())', '42501', 'permission denied for function leave_trip', 'signed out: nothing');

select * from finish();
rollback;
