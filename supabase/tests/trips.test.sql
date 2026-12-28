-- Trips (B5): invite links, joining from one, and adding places to a trip with one person on it.

begin;
set local client_min_messages = warning;
create extension if not exists pgtap with schema extensions;
select plan(43);

-- Sets the sample data aside. The rollback at the end puts it back.
truncate users, cities, places, clips cascade;
delete from auth.users;

create function pg_temp.person(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000003' || lpad(n::text, 2, '0'))::uuid;
$$;
create function pg_temp.sign_in(n int) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', pg_temp.person(n), 'role', 'authenticated')::text, true);
$$;
create function pg_temp.be_server() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.trip(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000003d' || n)::uuid;
$$;
create function pg_temp.place(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000003b' || n)::uuid;
$$;

insert into auth.users (id, email) select pg_temp.person(n), 'trips' || n || '@example.com' from generate_series(1, 15) as n;
-- Person 14 is 17. Person 15 has not finished signing up.
insert into users (id, name, username, birth_date, sign_up_method)
  select pg_temp.person(n), 'Trips ' || n, 'trips_' || n,
         case n when 14 then (current_date - interval '17 years')::date else '1999-01-01' end, 'email'
  from generate_series(1, 14) as n;
insert into cities (id, name, country_code, country, latitude, longitude) values
  (900000001, 'Testville', 'PT', 'Portugal', 38.7, -9.1);
insert into places (id, name, kind, city_id, latitude, longitude) values
  (pg_temp.place(1), 'Test Tower', 'sight', 900000001, 38.7, -9.1),
  (pg_temp.place(2), 'Test Bar', 'nightlife', 900000001, 38.7, -9.1);
insert into trips (id, owner_id, name, city_id) values
  (pg_temp.trip(1), pg_temp.person(1), 'Group', 900000001),
  (pg_temp.trip(2), pg_temp.person(1), 'Solo', 900000001),
  (pg_temp.trip(3), pg_temp.person(14), 'Teen solo', 900000001);

create temp table links (name text primary key, token text, expires_at timestamptz);
grant all on links to authenticated;

-- ---------- Making a link ----------

select pg_temp.sign_in(1);
insert into links select 'first', * from create_trip_invite(pg_temp.trip(1));
select is((select expires_at from links), now() + interval '7 days', 'a link lasts seven days');
select matches((select token from links), '^[0-9a-f]{64}$', 'and is too long to guess');
select throws_ok('select * from trip_invites', '42501', null, 'the app cannot read the saved links');
select pg_temp.sign_in(2);
select throws_ok($$ select create_trip_invite(pg_temp.trip(1)) $$, '42501', 'not found', 'someone outside the trip cannot invite');
select throws_ok($$ select create_trip_invite(null) $$, '42501', 'not found', 'nor can anyone invite to nothing');
select pg_temp.be_server();
select is((select count(*)::int from trip_invites i, links l where i.token_hash = l.token), 0, 'the link itself is not stored');

-- ---------- Looking before joining ----------

select pg_temp.sign_in(2);
select results_eq(
  $$ select trip_name, city_id, member_count, is_member, inviter_username from get_trip_invite((select token from links)) $$,
  $$ values ('Group', 900000001, 1, false, 'trips_1') $$, 'the card shows the trip and who invited you');
select is((select count(*)::int from trips), 0, 'but the trip stays closed until you join');
select throws_ok($$ select * from get_trip_invite('wrong') $$, 'P0002', 'not found', 'a wrong link opens nothing');
select throws_ok($$ select * from get_trip_invite(null) $$, 'P0002', 'not found', 'nor does an empty one');
select pg_temp.sign_in(15);
select throws_ok($$ select * from get_trip_invite((select token from links)) $$, '42501', 'signed out',
  'someone who has not passed the age check cannot look');
select throws_ok($$ select join_trip((select token from links)) $$, '42501', 'signed out', 'or join');
select pg_temp.be_server();
insert into blocks (blocker_id, blocked_id) values (pg_temp.person(1), pg_temp.person(3));
select pg_temp.sign_in(3);
select results_eq(
  $$ select trip_name, invited_by, inviter_name from get_trip_invite((select token from links)) $$,
  $$ values ('Group', null::uuid, null::text) $$, 'the card does not name someone who blocked you');

-- ---------- Joining ----------

select pg_temp.sign_in(2);
select is(join_trip((select token from links)), pg_temp.trip(1), 'the link adds you');
select is((select name from trips), 'Group', 'and opens the trip');
select results_eq(
  'select sender_id, kind::text from chat_messages', $$ values (pg_temp.person(2), 'joined') $$, 'and the chat says so');
select is(join_trip((select token from links)), pg_temp.trip(1), 'opening it again');
select is((select count(*)::int from chat_messages), 1, 'changes nothing');
select is((select is_contributor from trip_members where user_id = pg_temp.person(2)), false, 'a new member is not a contributor');

select pg_temp.be_server();
insert into trip_members (trip_id, user_id) select pg_temp.trip(1), pg_temp.person(n) from generate_series(4, 13) as n;
select pg_temp.sign_in(14);
select throws_ok($$ select join_trip((select token from links)) $$, 'P0001', 'trip is full', 'a thirteenth person is refused');

-- ---------- Links that stop working ----------

select pg_temp.sign_in(13);
insert into links select 'theirs', * from create_trip_invite(pg_temp.trip(1));
delete from trip_members where trip_id = pg_temp.trip(1) and user_id = pg_temp.person(13);
select throws_ok($$ select join_trip((select token from links where name = 'theirs')) $$, 'P0002', 'not found',
  'someone who leaves takes their links with them');
select lives_ok($$ select * from get_trip_invite((select token from links where name = 'first')) $$, 'and nobody else''s');
select pg_temp.sign_in(1);
delete from trip_members where trip_id = pg_temp.trip(1) and user_id = pg_temp.person(12);
select pg_temp.sign_in(12);
select throws_ok($$ select join_trip((select token from links where name = 'first')) $$, 'P0002', 'not found',
  'someone who was removed cannot come back with an old link');
select pg_temp.sign_in(1);
insert into links select 'old', * from create_trip_invite(pg_temp.trip(1));
select pg_temp.be_server();
update trip_invites set expires_at = now();
select pg_temp.sign_in(12);
select throws_ok($$ select * from get_trip_invite((select token from links where name = 'old')) $$, 'P0001', 'expired', 'after seven days the card says so');
select throws_ok($$ select join_trip((select token from links where name = 'old')) $$, 'P0001', 'expired', 'and nobody can join');

-- ---------- Adding places alone ----------

select pg_temp.sign_in(1);
select lives_ok($$ select add_trip_ideas(pg_temp.trip(2), array[pg_temp.place(1), pg_temp.place(1), pg_temp.place(2)]) $$,
  'on your own trip places go in at once');
select results_eq('select added_by, count(*)::int from trip_ideas group by 1', $$ values (pg_temp.person(1), 2) $$, 'once each');
select lives_ok($$ select add_trip_ideas(pg_temp.trip(2), array[pg_temp.place(1)]) $$, 'adding one again is fine');
select is((select count(*)::int from trip_ideas), 2, 'and changes nothing');
select throws_ok($$ select add_trip_ideas(pg_temp.trip(1), array[pg_temp.place(1)]) $$, '42501', 'a group trip needs a vote', 'a group has to vote');
select throws_ok($$ select add_trip_ideas(pg_temp.trip(2), array[gen_random_uuid()]) $$, 'P0002', 'not found', 'an invented place is refused');
select throws_ok($$ select add_trip_ideas(pg_temp.trip(2), '{}') $$, '22023', null, 'so is an empty list');
select throws_ok($$ select add_trip_ideas(pg_temp.trip(2), array[pg_temp.place(1)], gen_random_uuid()) $$, 'P0002', 'not found',
  'and a clip that is not live');
select pg_temp.be_server();
create temp table others as select id from trip_ideas;
grant select on others to authenticated;
select pg_temp.sign_in(14);
select throws_ok($$ select add_trip_ideas(pg_temp.trip(3), array[pg_temp.place(2)]) $$, 'P0002', 'not found', 'under 18 cannot add nightlife');
select throws_ok($$ select remove_trip_idea((select id from others limit 1)) $$, '42501', 'not found', 'nobody can drop a place from a trip they are not on');
select pg_temp.sign_in(1);
select remove_trip_idea((select id from trip_ideas where place_id = pg_temp.place(2)));
select is((select count(*)::int from trip_ideas), 1, 'you can drop your own');
select pg_temp.be_server();
update trips set plan_checked_at = now() where id = pg_temp.trip(2);
insert into trip_ideas (trip_id, place_id) values (pg_temp.trip(1), pg_temp.place(1));
select pg_temp.sign_in(1);
select throws_ok($$ select add_trip_ideas(pg_temp.trip(2), array[pg_temp.place(2)]) $$, '55000', null, 'a planned trip waits for the planner');
select lives_ok(format('select remove_trip_idea(%L)', (select id from trip_ideas where trip_id = pg_temp.trip(1))),
  'and the owner of a group trip can drop an idea');

-- ---------- Making a trip again after a lost connection ----------

-- The app sends the same ID, and replaces the trip if the first try did arrive.
select lives_ok($$ insert into trips (id, owner_id, name, city_id) values (pg_temp.trip(4), pg_temp.person(1), 'First try', 900000001) $$,
  'the app can choose the ID of a new trip');
select throws_ok($$ insert into trips (id, owner_id, name, city_id) values (pg_temp.trip(4), pg_temp.person(1), 'Again', 900000001) $$,
  '23505', null, 'the same ID never makes a second trip');
delete from trips where id = pg_temp.trip(4);
select lives_ok($$ insert into trips (id, owner_id, name, city_id) values (pg_temp.trip(4), pg_temp.person(1), 'Again', 900000001) $$,
  'and the owner can put the new one in its place');
select is((select count(*)::int from trips where name in ('First try', 'Again')), 1, 'which leaves one trip');
select is((select count(*)::int from trip_members where trip_id = pg_temp.trip(4)), 1, 'with its owner on it');

select * from finish();
rollback;
