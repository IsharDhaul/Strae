-- Bars and clubs in a trip with someone under 18 (B13): which places count as one, who gets its
-- name, and the third vote answer.

begin;
set local client_min_messages = warning;
create extension if not exists pgtap with schema extensions;
select plan(44);

-- Sets the sample data aside. The rollback at the end puts it back.
truncate users, cities, places, clips cascade;
delete from auth.users;

create function pg_temp.person(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000013' || lpad(n::text, 2, '0'))::uuid;
$$;
create function pg_temp.sign_in(n int) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', pg_temp.person(n), 'role', 'authenticated')::text, true);
$$;
create function pg_temp.be_server() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.trip(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000013d' || n)::uuid;
$$;
create function pg_temp.place(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000013b' || n)::uuid;
$$;
create function pg_temp.clip(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000013c' || n)::uuid;
$$;
create function pg_temp.vote(n int) returns uuid language sql as $$
  select id from public.trip_polls where place_id = pg_temp.place(n) order by opened_at desc limit 1;
$$;
-- The names the signed-in person gets on a trip.
create function pg_temp.bars(n int) returns text language sql as $$
  select string_agg(name, ', ' order by name) from public.get_trip_bars(pg_temp.trip(n));
$$;

-- People 1 and 2 are adults, 3 and 4 are 17, and 5 is an adult on no trip.
insert into auth.users (id, email) select pg_temp.person(n), 'bars' || n || '@example.com' from generate_series(1, 5) as n;
insert into users (id, name, username, birth_date, sign_up_method)
  select pg_temp.person(n), 'Bars ' || n, 'bars_' || n,
         case when n in (3, 4) then (current_date - interval '17 years')::date else '1999-01-01' end, 'email'
  from generate_series(1, 5) as n;
insert into cities (id, name, country_code, country, latitude, longitude) values
  (900000001, 'Testville', 'PT', 'Portugal', 38.7, -9.1), (900000002, 'Testburg', 'US', 'United States', 40, -100);
insert into places (id, name, kind, category, city_id, latitude, longitude, description, photo_url, photo_credit) values
  (pg_temp.place(1), 'Planned Bar', 'nightlife', 'bar', 900000001, 38.7, -9.1, 'secret', 'https://example.com/1.jpg', 'x'),
  (pg_temp.place(2), 'Idea Club', 'nightlife', 'dance_club', 900000001, 38.7, -9.1, null, null, null),
  (pg_temp.place(3), 'Voted Bar', 'nightlife', 'bar', 900000001, 38.7, -9.1, null, null, null),
  (pg_temp.place(4), 'Liked Bar', 'nightlife', 'bar', 900000001, 38.7, -9.1, null, null, null),
  (pg_temp.place(5), 'Big House', 'nightlife', 'casino', 900000001, 38.7, -9.1, null, null, null),
  (pg_temp.place(6), 'Doll Strip Club', 'nightlife', 'dance_club', 900000001, 38.7, -9.1, null, null, null),
  (pg_temp.place(7), 'Other Bar', 'nightlife', 'bar', 900000002, 40, -100, null, null, null),
  (pg_temp.place(8), 'Test Tower', 'sight', 'monument', 900000001, 38.7, -9.1, null, null, null);

-- ---------- Which places count as a bar or club ----------

select results_eq('select minimum_age::int from places order by id', array[18, 18, 18, 18, null, null, 21, null],
  'bars and clubs get the local age, and a casino, a strip club and a sight get none');
select is(private.local_bar_age('JP')::int, 20, 'the age is the local one');
select is(private.local_bar_age('DE')::int, 18, 'and never under 18');
select is(private.is_bar_or_club(category, name), wanted, name || ', ' || coalesce(category, 'unknown'))
  from (values
    ('bar', 'Ladies and Gentlemen', true), ('lounge', 'Sunset Lounge', true), ('winery', 'Essex Wines', true),
    ('bar', 'Fontana''s Gentlemen''s Club', false), ('bar', 'Gran Casino', false), ('dance_club', 'Cabaret Rojo', false),
    ('bar', '吉原ソープランド', false), ('bar', 'Topless Tuesday', false),
    ('nightlife_venue', 'The Spot', false), (null, 'The Spot', false)) as t (category, name, wanted);
update places set is_adult_venue = true where id = pg_temp.place(7);
select is(minimum_age::int, null, 'one that only a person could tell is hidden by hand') from places where id = pg_temp.place(7);
update places set name = 'Other Bar 2', category = 'bar' where id = pg_temp.place(7);
select is(minimum_age::int, null, 'and importing it again keeps it hidden') from places where id = pg_temp.place(7);

-- ---------- Who gets the name ----------

-- Trip 1 has adults 1 and 2 and 17-year-old 3. Trip 2 has only 3 and 4. Trip 3 has only adults.
insert into trips (id, owner_id, name, city_id, starts_on, ends_on, plan_checked_at) values
  (pg_temp.trip(1), pg_temp.person(1), 'Mixed', 900000001, current_date + 5, current_date + 6, now()),
  (pg_temp.trip(2), pg_temp.person(3), 'All under 18', 900000001, null, null, null),
  (pg_temp.trip(3), pg_temp.person(1), 'Adults', 900000001, null, null, null);
insert into trip_members (trip_id, user_id) values
  (pg_temp.trip(1), pg_temp.person(2)), (pg_temp.trip(1), pg_temp.person(3)), (pg_temp.trip(2), pg_temp.person(4)),
  (pg_temp.trip(3), pg_temp.person(2));
insert into trip_items (trip_id, place_id, day, starts_at, ends_at, reason) values
  (pg_temp.trip(1), pg_temp.place(1), current_date + 5, '21:00', '22:00', 'x'),
  (pg_temp.trip(1), pg_temp.place(5), current_date + 5, '23:00', '23:30', 'x');
insert into trip_ideas (trip_id, place_id) values
  (pg_temp.trip(1), pg_temp.place(2)), (pg_temp.trip(1), pg_temp.place(6)), (pg_temp.trip(2), pg_temp.place(2)),
  (pg_temp.trip(3), pg_temp.place(7));
insert into clips (id, source, uploader_id, status, city_id, confirmed_ownership_at, shows_nightlife, reviewed_at, duration_seconds, video_playback_id)
  values (pg_temp.clip(1), 'user-upload', pg_temp.person(5), 'in-review', 900000001, now(), true, now(), 10, 'play-1');
insert into licenses (kind, clip_id, user_id, terms_version, proof_method) values ('upload', pg_temp.clip(1), pg_temp.person(5), 'v1', 'in-app');
update clips set status = 'live';
insert into clip_places (clip_id, place_id) values (pg_temp.clip(1), pg_temp.place(4)), (pg_temp.clip(1), pg_temp.place(5));
insert into interactions (user_id, clip_id, liked_at) values
  (pg_temp.person(1), pg_temp.clip(1), now()), (pg_temp.person(2), pg_temp.clip(1), now()), (pg_temp.person(4), pg_temp.clip(1), now());

select pg_temp.sign_in(1);
select lives_ok($$ select propose_places(pg_temp.trip(1), array[pg_temp.place(3)]) $$, 'an adult puts a bar to the vote');
select is(pg_temp.bars(1), null, 'and gets nothing here, because they can read the places');
select pg_temp.sign_in(3);
select is(pg_temp.bars(1), 'Idea Club, Liked Bar, Planned Bar, Voted Bar',
  'under 18 gets the bars and clubs in the plan, the ideas, the votes and the liked clips, and no casino or strip club');
select results_eq($$ select id, city_id, latitude, longitude, minimum_age::int from get_trip_bars(pg_temp.trip(1)) where name = 'Planned Bar' $$,
  $$ values (pg_temp.place(1), 900000001, 38.7::float8, -9.1::float8, 18) $$, 'with the pin and the local age');
select is_empty($$ select 1 from places where kind = 'nightlife' $$, 'and still can''t read the place itself');
select is_empty($$ select 1 from clips $$, 'or its clip');
select is(pg_temp.bars(2), null, 'nothing on a trip where nobody is 18 or over');
select is(pg_temp.bars(3), null, 'nothing on someone else''s trip');
select results_eq('select * from get_hidden_trip_likes(pg_temp.trip(1)) order by bar_id',
  $$ values (array[pg_temp.person(1), pg_temp.person(2)], pg_temp.place(4)), (array[pg_temp.person(1), pg_temp.person(2)], null) $$,
  'a liked bar says which one it is, and a liked casino does not');
select results_eq('select * from get_hidden_trip_likes(pg_temp.trip(2))',
  $$ values (array[pg_temp.person(4)], null::uuid), (array[pg_temp.person(4)], null) $$, 'nor does a bar when nobody is 18 or over');
select throws_ok($$ select propose_places(pg_temp.trip(1), array[pg_temp.place(4)]) $$, 'P0002', 'not found', 'under 18 still can''t propose one');
select is((select count(*)::int from search_places('bar')), 0, 'or find one in search');
select pg_temp.sign_in(5);
select is(pg_temp.bars(1), null, 'a stranger gets nothing');
select pg_temp.be_server();
select ok(not has_function_privilege('anon', 'public.get_trip_bars(uuid)', 'execute'), 'and signed out it is refused');

-- ---------- The third answer ----------

select pg_temp.sign_in(3);
select throws_ok($$ select cast_vote(pg_temp.vote(3), 'yes') $$, '42501', 'too young to be in', 'under 18 can''t say "I''m in"');
select is(cast_vote(pg_temp.vote(3), 'no')::text, 'open', 'they can say no');
select is(cast_vote(pg_temp.vote(3), 'yes-without-me')::text, 'passed', 'and "go without me" counts as a yes, which is 2 of 3');
select is((select result::text from trip_polls where id = pg_temp.vote(3)), 'kept-as-idea', 'so the bar goes on the trip');

select pg_temp.be_server();
delete from trip_ideas where place_id = pg_temp.place(6);
select pg_temp.sign_in(1);
select lives_ok($$ select propose_places(pg_temp.trip(1), array[pg_temp.place(6), pg_temp.place(8)]) $$, 'votes on a strip club and a sight');
select throws_ok($$ select cast_vote(pg_temp.vote(8), 'yes-without-me') $$, '22023', 'not an answer here', 'an ordinary place has two answers');
select throws_ok($$ select cast_vote(pg_temp.vote(6), 'yes-without-me') $$, '22023', 'not an answer here', 'so does an adult venue');
select pg_temp.sign_in(3);
select is(cast_vote(pg_temp.vote(8), 'yes')::text, 'passed', 'under 18 says a plain yes to an ordinary place');
select lives_ok(format('select propose_removal(%L)', (select id from trip_items where place_id = pg_temp.place(1))), 'and can ask to drop a bar');
select pg_temp.sign_in(2);
select throws_ok($$ select cast_vote(pg_temp.vote(1), 'yes-without-me') $$, '22023', 'not an answer here', 'which has two answers');

-- After 48 hours the votes cast decide, and both kinds of yes still count the same.
select pg_temp.be_server();
insert into trip_members (trip_id, user_id) values (pg_temp.trip(1), pg_temp.person(4)), (pg_temp.trip(1), pg_temp.person(5));
delete from trip_ideas where trip_id = pg_temp.trip(1);
select pg_temp.sign_in(1);
select lives_ok($$ select propose_places(pg_temp.trip(1), array[pg_temp.place(2)]) $$, 'a vote in a group of five');
select cast_vote(pg_temp.vote(2), 'no');
select pg_temp.sign_in(2);
select is(cast_vote(pg_temp.vote(2), 'yes-without-me')::text, 'open', 'an adult can say "go without me" too');
select pg_temp.sign_in(3);
select cast_vote(pg_temp.vote(2), 'yes-without-me');
select pg_temp.be_server();
update trip_polls set closes_at = now() where id = pg_temp.vote(2);
select private.close_due_polls();
select is((select status::text from trip_polls where id = pg_temp.vote(2)), 'passed', '2 yes and 1 no passes when it closes');

-- The adults leave, and the names go with them.
delete from trip_members where trip_id = pg_temp.trip(1) and user_id in (pg_temp.person(2), pg_temp.person(5));
select pg_temp.sign_in(3);
select isnt(pg_temp.bars(1), null, 'with one adult left the names stay');
select pg_temp.be_server();
update trips set owner_id = pg_temp.person(3) where id = pg_temp.trip(1);
delete from trip_members where trip_id = pg_temp.trip(1) and user_id = pg_temp.person(1);
select pg_temp.sign_in(3);
select is(pg_temp.bars(1), null, 'with none they are hidden again');

select * from finish();
rollback;
