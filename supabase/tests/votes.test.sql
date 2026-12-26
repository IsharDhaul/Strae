-- Group votes (B6): opening them, the three rules for passing, and who may do what.

begin;
set local client_min_messages = warning;
create extension if not exists pgtap with schema extensions;
select plan(41);

-- Sets the sample data aside. The rollback at the end puts it back.
delete from auth.users;
truncate users, cities, places, clips cascade;

create function pg_temp.person(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000005' || lpad(n::text, 2, '0'))::uuid;
$$;
create function pg_temp.sign_in(n int) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', pg_temp.person(n), 'role', 'authenticated')::text, true);
$$;
create function pg_temp.be_server() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.trip(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000005d' || n)::uuid;
$$;
create function pg_temp.place(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000005b' || n)::uuid;
$$;
-- The open vote about a place, or else the one that passed.
create function pg_temp.vote(n int) returns uuid language sql as $$
  select id from public.trip_polls where place_id = pg_temp.place(n) order by (status = 'open') desc, (status = 'passed') desc limit 1;
$$;
create function pg_temp.state(n int) returns text language sql as $$
  select status || ' ' || coalesce(result::text, '-') from public.trip_polls where id = pg_temp.vote(n);
$$;

insert into auth.users (id, email) select pg_temp.person(n), 'votes' || n || '@example.com' from generate_series(1, 6) as n;
-- Person 4 is 17. Person 5 is on no trip.
insert into users (id, name, username, birth_date, sign_up_method)
  select pg_temp.person(n), 'Votes ' || n, 'votes_' || n,
         case n when 4 then (current_date - interval '17 years')::date else '1999-01-01' end, 'email'
  from generate_series(1, 6) as n;
insert into cities (id, name, country_code, country, latitude, longitude) values
  (900000001, 'Testville', 'PT', 'Portugal', 38.7, -9.1);
insert into places (id, name, kind, city_id, latitude, longitude, is_closed)
  select pg_temp.place(n), 'Place ' || n, case n when 8 then 'nightlife' else 'sight' end::place_kind, 900000001, 38.7, -9.1, n = 9
  from generate_series(1, 9) as n;
insert into trips (id, owner_id, name, city_id, starts_on, ends_on, plan_checked_at) values
  (pg_temp.trip(1), pg_temp.person(1), 'Group', 900000001, current_date + 5, current_date + 6, now()),
  (pg_temp.trip(2), pg_temp.person(1), 'Solo', 900000001, null, null, null);
insert into trip_members (trip_id, user_id) select pg_temp.trip(1), pg_temp.person(n) from generate_series(2, 4) as n;
insert into trip_items (id, trip_id, place_id, day, starts_at, ends_at, travel_mode, travel_minutes, reason) values
  (pg_temp.trip(5), pg_temp.trip(1), pg_temp.place(5), current_date + 5, '10:00', '11:00', null, null, 'x'),
  (pg_temp.trip(6), pg_temp.trip(1), pg_temp.place(6), current_date + 5, '12:00', '13:00', 'walk', 9, 'x'),
  (pg_temp.trip(7), pg_temp.trip(1), pg_temp.place(7), current_date + 5, '14:00', '15:00', 'walk', 5, 'x');

-- ---------- Opening ----------

select pg_temp.sign_in(1);
select is((select count(*)::int from propose_places(pg_temp.trip(1),
  array[pg_temp.place(1), pg_temp.place(2), pg_temp.place(2), pg_temp.place(5)])), 2, 'each new place gets one vote');
select results_eq(
  $$ select v.user_id, v.answer::text, p.closes_at = now() + interval '48 hours' from trip_polls p join poll_votes v on v.poll_id = p.id where p.place_id = pg_temp.place(1) $$,
  $$ values (pg_temp.person(1), 'yes', true) $$, 'open for 48 hours, with the yes of whoever asked');
select is((select count(*)::int from chat_messages where kind = 'vote' and sender_id = pg_temp.person(1)), 2, 'and a card in the chat');
select is((select count(*)::int from propose_places(pg_temp.trip(1), array[pg_temp.place(1)])), 0, 'a place already being voted on is skipped');
select throws_ok($$ select propose_places(pg_temp.trip(2), array[pg_temp.place(1)]) $$, '55000', null, 'a trip with one person needs no vote');
select throws_ok($$ select propose_places(pg_temp.trip(1), array[pg_temp.place(9)]) $$, 'P0002', 'not found', 'a place that closed for good is refused');
select throws_ok($$ select add_trip_ideas(pg_temp.trip(2), array[pg_temp.place(9)]) $$, 'P0002', 'not found', 'alone too');
select throws_ok($$ select propose_places(pg_temp.trip(1), array[pg_temp.place(3)], gen_random_uuid()) $$, 'P0002', 'not found', 'so is a clip that is not live');
select pg_temp.sign_in(4);
select throws_ok($$ select propose_places(pg_temp.trip(1), array[pg_temp.place(8)]) $$, 'P0002', 'not found', 'under 18 cannot propose nightlife');
select pg_temp.sign_in(5);
select throws_ok($$ select propose_places(pg_temp.trip(1), array[pg_temp.place(3)]) $$, '42501', 'not found', 'nor can anyone outside the trip propose');

-- ---------- More than half of everyone ----------

select pg_temp.be_server();
create temp table votes_open as select pg_temp.vote(1) as first;
grant select on votes_open to authenticated;
select pg_temp.sign_in(5);
select throws_ok($$ select cast_vote((select first from votes_open), 'yes') $$, '42501', 'not found', 'an outsider cannot vote');
select throws_ok($$ select cast_vote(gen_random_uuid(), 'yes') $$, '42501', 'not found', 'on anything');
select pg_temp.sign_in(2);
select is(cast_vote(pg_temp.vote(1), 'yes'), 'open', 'two of four is not more than half');
select is(cast_vote(pg_temp.vote(1), 'no'), 'open', 'an answer can change');
select is((select count(*)::int from poll_votes where user_id = pg_temp.person(2)), 1, 'and still counts once');
select is(cast_vote(pg_temp.vote(1), 'yes'), 'open', 'and change back');
select pg_temp.sign_in(3);
select is(cast_vote(pg_temp.vote(1), 'yes'), 'passed', 'the third yes of four passes it');
select is(pg_temp.state(1), 'passed kept-as-idea', 'the vote says where it went');
select results_eq('select place_id, added_by from trip_ideas', $$ values (pg_temp.place(1), pg_temp.person(1)) $$, 'and the place is on the trip');
select pg_temp.sign_in(4);
select throws_ok($$ select cast_vote(pg_temp.vote(1), 'no') $$, 'P0001', 'expired', 'a closed vote takes no more answers');
select throws_ok($$ insert into poll_votes (poll_id, user_id, answer) values (pg_temp.vote(2), pg_temp.person(4), 'yes') $$, '42501', null, 'and nobody can write one in directly');

-- ---------- After 48 hours ----------

select pg_temp.sign_in(2);
select propose_places(pg_temp.trip(1), array[pg_temp.place(3), pg_temp.place(4)]);
select cast_vote(pg_temp.vote(2), 'no');
select pg_temp.sign_in(3);
select cast_vote(pg_temp.vote(4), 'no');
select pg_temp.sign_in(1);
select cast_vote(pg_temp.vote(4), 'no');
select pg_temp.be_server();
select private.close_due_polls();
select is(pg_temp.state(3), 'open -', 'the timer leaves a vote alone until its time is up');
update trip_polls set closes_at = now() where status = 'open';
select pg_temp.sign_in(3);
select throws_ok($$ select cast_vote(pg_temp.vote(2), 'yes') $$, 'P0001', 'expired', 'nobody can answer after 48 hours, even before the timer runs');
select throws_ok('select private.close_due_polls()', '42501', null, 'and the app cannot run the timer');
select pg_temp.be_server();
select private.close_due_polls();
select is(pg_temp.state(3), 'passed kept-as-idea', 'then most of the votes cast decides, even one');
select is(pg_temp.state(2), 'failed left-as-is', 'a tie leaves it out');
select is(pg_temp.state(4), 'failed left-as-is', 'and so does a no');

-- ---------- Removing a stop ----------

select pg_temp.sign_in(1);
select is(propose_removal(pg_temp.trip(6)), propose_removal(pg_temp.trip(6)), 'asking twice to drop a stop is one vote');
select pg_temp.sign_in(5);
select throws_ok($$ select propose_removal(pg_temp.trip(5)) $$, '42501', 'not found', 'an outsider cannot ask');
select throws_ok($$ select propose_removal(gen_random_uuid()) $$, '42501', 'not found', 'nor about a stop that is not there');
select pg_temp.sign_in(2);
select cast_vote(pg_temp.vote(6), 'yes');
select pg_temp.sign_in(3);
select cast_vote(pg_temp.vote(6), 'yes');
select is(pg_temp.state(6), 'passed removed', 'a passed vote removes the stop');
select results_eq('select place_id, travel_mode::text, travel_minutes from trip_items order by starts_at',
  $$ values (pg_temp.place(5), null::text, null::int), (pg_temp.place(7), null, null) $$, 'and the next stop no longer says how to get there from it');

-- ---------- Strae's suggestions ----------

select pg_temp.be_server();
insert into chat_messages (id, trip_id, kind, body, day) values (pg_temp.trip(8), pg_temp.trip(1), 'suggestion', 'x', current_date + 5);
insert into suggestion_places (message_id, place_id) values (pg_temp.trip(8), pg_temp.place(2)), (pg_temp.trip(8), pg_temp.place(5));
select pg_temp.sign_in(2);
select is(propose_suggestion(pg_temp.trip(8), pg_temp.place(2)), propose_suggestion(pg_temp.trip(8), pg_temp.place(2)),
  'a suggestion goes to one vote');
select results_eq(
  $$ select p.is_from_strae, p.proposed_by, (select count(*)::int from poll_votes v where v.poll_id = p.id)
     from trip_polls p where p.id = (select poll_id from suggestion_places where place_id = pg_temp.place(2)) $$,
  $$ values (true, null::uuid, 0) $$, 'as Strae''s, which has no vote');
select throws_ok($$ select propose_suggestion(pg_temp.trip(8), pg_temp.place(3)) $$, 'P0002', 'not found', 'only a place on the card');
select throws_ok($$ select propose_suggestion(pg_temp.trip(8), pg_temp.place(5)) $$, '23505', null, 'and not one already on the trip');
select pg_temp.sign_in(5);
select throws_ok($$ select propose_suggestion(pg_temp.trip(8), pg_temp.place(2)) $$, '42501', 'not found', 'and not by an outsider');

-- ---------- When someone leaves ----------

select pg_temp.sign_in(1);
select cast_vote(pg_temp.vote(2), 'yes');
select pg_temp.sign_in(2);
select is(cast_vote(pg_temp.vote(2), 'yes'), 'open', 'two of four again');
select pg_temp.sign_in(4);
delete from trip_members where user_id = pg_temp.person(4);
select pg_temp.sign_in(1);
select is(pg_temp.state(2), 'passed kept-as-idea', 'and it passes when one of the four leaves');
select propose_places(pg_temp.trip(1), array[pg_temp.place(4)]);
select pg_temp.sign_in(2);
select cast_vote(pg_temp.vote(4), 'yes');
select is(pg_temp.state(4), 'passed kept-as-idea', 'a place voted down can be asked again');

select pg_temp.be_server();
select set_config('role', 'anon', true);
select throws_ok($$ select cast_vote(gen_random_uuid(), 'yes') $$, '42501', 'permission denied for function cast_vote', 'signed out: no voting');

select * from finish();
rollback;
