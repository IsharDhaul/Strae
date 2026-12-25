-- The two-strangers test (PRD section 14). Signs in as different people and checks what each can
-- reach: two strangers, two friends, someone blocked, and someone who is not signed in.

begin;
set local client_min_messages = warning;
create extension if not exists pgtap with schema extensions;
select plan(46);

-- Sets the sample data aside. The rollback at the end puts it back.
delete from auth.users;
truncate users, cities, places, clips cascade;

create function pg_temp.sign_in(who uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', who, 'role', 'authenticated')::text, true);
$$;

-- ---------- People: Mia and Noah are strangers, Ana and Ben are friends ----------

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000a1', 'mia@example.com'),
  ('00000000-0000-4000-8000-0000000000a2', 'noah@example.com'),
  ('00000000-0000-4000-8000-0000000000a3', 'ana@example.com'),
  ('00000000-0000-4000-8000-0000000000a4', 'ben@example.com');

insert into users (id, name, username, birth_date, sign_up_method) values
  ('00000000-0000-4000-8000-0000000000a1', 'Mia', 'test_mia', '1999-01-01', 'email'),
  ('00000000-0000-4000-8000-0000000000a2', 'Noah', 'test_noah', '1999-01-01', 'email'),
  ('00000000-0000-4000-8000-0000000000a3', 'Ana', 'test_ana', '1999-01-01', 'email'),
  ('00000000-0000-4000-8000-0000000000a4', 'Ben', 'test_ben', '1999-01-01', 'email');

insert into friendships (requester_id, addressee_id, status) values
  ('00000000-0000-4000-8000-0000000000a3', '00000000-0000-4000-8000-0000000000a4', 'accepted');

insert into cities (id, name, country_code, country, latitude, longitude) values
  (900000001, 'Testville', 'PT', 'Portugal', 38.7, -9.1);
insert into places (id, name, kind, city_id, latitude, longitude, overture_id) values
  ('00000000-0000-4000-8000-0000000000b1', 'Test Tower', 'sight', 900000001, 38.7, -9.1, 'test-tower');

-- Mia and Ana each have a trip with a chat, a stop, a vote and an idea, and a ranked past trip.
insert into trips (id, owner_id, name, city_id) values
  ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000a1', 'Mia trip', 900000001),
  ('00000000-0000-4000-8000-0000000000c3', '00000000-0000-4000-8000-0000000000a3', 'Ana trip', 900000001);
insert into chat_messages (trip_id, sender_id, kind, body) values
  ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000a1', 'message', 'hello');
insert into trip_items (trip_id, place_id, day, starts_at, ends_at, reason) values
  ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000b1', '2027-05-01', '09:00', '10:00', 'x');
insert into trip_ideas (trip_id, place_id, added_by) values
  ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-0000000000a1');
insert into trip_polls (id, trip_id, place_id, kind, proposed_by) values
  ('00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000c1',
   '00000000-0000-4000-8000-0000000000b1', 'add', '00000000-0000-4000-8000-0000000000a1');
insert into poll_votes (poll_id, user_id, answer) values
  ('00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000a1', 'yes');

insert into chat_messages (id, trip_id, kind, body, day) values
  ('00000000-0000-4000-8000-0000000000d2', '00000000-0000-4000-8000-0000000000c1', 'suggestion', 'x', '2027-05-01');
insert into suggestion_places (message_id, place_id) values
  ('00000000-0000-4000-8000-0000000000d2', '00000000-0000-4000-8000-0000000000b1');

insert into past_trips (id, user_id, name, added_from, month) values
  ('00000000-0000-4000-8000-0000000000e1', '00000000-0000-4000-8000-0000000000a1', 'Mia past', 'photos', '2024-05'),
  ('00000000-0000-4000-8000-0000000000e3', '00000000-0000-4000-8000-0000000000a3', 'Ana past', 'photos', '2024-05');
insert into visits (user_id, past_trip_id, city_id, days, source, is_over) values
  ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000e1', 900000001, 3, 'photos', true),
  ('00000000-0000-4000-8000-0000000000a3', '00000000-0000-4000-8000-0000000000e3', 900000001, 3, 'photos', true);
insert into rankings (user_id, kind, city_id, reaction, position, score) values
  ('00000000-0000-4000-8000-0000000000a1', 'city', 900000001, 'loved', 1, 9.5),
  ('00000000-0000-4000-8000-0000000000a3', 'city', 900000001, 'loved', 1, 9.5);

-- ---------- Every table ----------

select is_empty(
  $$ select relname from pg_class
     where relnamespace = 'public'::regnamespace and relkind in ('r', 'p') and not relrowsecurity $$,
  'every table has row-level security on');

select is_empty(
  $$ select c.relname, p.privilege from pg_class c
     cross join (values ('select'), ('insert'), ('update')) as p (privilege)
     where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm')
       and has_any_column_privilege('anon', c.oid, p.privilege) $$,
  'someone who is not signed in can reach no table');

select is_empty(
  $$ select t.name, p.privilege
     from unnest(array['licenses', 'code_requests', 'plan_runs', 'strae_shorts', 'config', 'travel_times',
       'clip_signals', 'place_signals', 'taste_profiles', 'trip_invites', 'search_misses']) as t (name)
     cross join (values ('select'), ('insert'), ('update'), ('delete')) as p (privilege)
     where has_table_privilege('authenticated', 'public.' || t.name, p.privilege) $$,
  'server-only tables are closed to the app');

-- ---------- A stranger ----------

select pg_temp.sign_in('00000000-0000-4000-8000-0000000000a1');
select is((select count(*)::int from trips), 1, 'Mia sees her own trip');
select is((select count(*)::int from trip_members), 1, 'and is a member of it');
select is((select count(*)::int from chat_messages), 2, 'and its chat');
select is((select count(*)::int from suggestion_places), 1, 'and what Strae suggested in it');
select is((select count(*)::int from trip_items), 1, 'and its stops');
select is((select count(*)::int from poll_votes), 1, 'and its votes');
select is((select birth_date from users), '1999-01-01'::date, 'and her own birth date');
select is((select count(*)::int from visits), 1, 'and her own visits');

select pg_temp.sign_in('00000000-0000-4000-8000-0000000000a2');
select is_empty('select id from trips', 'a stranger sees no trips');
select is_empty('select user_id from trip_members', 'nor who is on them');
select is_empty('select id from chat_messages', 'nor chats');
select is_empty('select id from trip_items', 'nor stops');
select is_empty('select id from trip_ideas', 'nor ideas');
select is_empty('select id from trip_polls', 'nor polls');
select is_empty('select poll_id from poll_votes', 'nor votes');
select is_empty('select place_id from suggestion_places', 'nor what Strae suggested');
select is((select count(*)::int from users), 1, 'nor birth dates: only their own account row');
select is_empty('select id from past_trips', 'nor past trips');
select is_empty('select id from visits', 'nor visits');
select is_empty('select id from rankings', 'nor scores');
select is_empty('select city_id from shared_visits', 'nor visits through the shared view');
select is_empty('select city_id from shared_rankings', 'nor scores through the shared view');
select results_eq('select username from people', array['test_noah'], 'nobody can page through strangers');

select throws_ok(
  $$ insert into chat_messages (id, trip_id, sender_id, kind, body) values
     (gen_random_uuid(), '00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000a2', 'message', 'hi') $$,
  '42501', null, 'a stranger cannot write in a chat');
select throws_ok(
  $$ insert into trip_members (trip_id, user_id) values
     ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000a2') $$,
  '42501', null, 'nor add themselves to a trip');
select throws_ok(
  $$ insert into friendships (requester_id, addressee_id, status) values
     ('00000000-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-0000000000a1', 'accepted') $$,
  '42501', null, 'nor make a friend without asking');

-- ---------- Friends ----------

select pg_temp.sign_in('00000000-0000-4000-8000-0000000000a4');
select is_empty('select city_id from shared_visits', '"Only you" hides visits from a friend');
select is_empty('select city_id from shared_rankings', 'and scores');
select results_eq('select username from people order by 1', array['test_ana', 'test_ben'], 'friends see each other''s name');
select is_empty('select id from trips', 'but not a trip that has not ended');

reset role;
update users set visibility = 'friends' where id = '00000000-0000-4000-8000-0000000000a3';
insert into cities (id, name, country_code, country, latitude, longitude) values
  (900000002, 'Hereandnow', 'PT', 'Portugal', 41.1, -8.6);
insert into visits (user_id, city_id, source, is_over) values
  ('00000000-0000-4000-8000-0000000000a3', 900000002, 'app-open', false);

select pg_temp.sign_in('00000000-0000-4000-8000-0000000000a4');
select results_eq('select city_id from shared_visits', array[900000001],
  '"Friends" shows a friend the cities, but never where someone is now');
select results_eq('select city_id from shared_rankings', array[900000001], 'and the scores');
select is_empty('select id from visits', 'but never the table that holds the month');
select columns_are('public', 'shared_visits', array['user_id', 'city_id'], 'the shared view has no month, dates or days');

select pg_temp.sign_in('00000000-0000-4000-8000-0000000000a2');
select is_empty('select city_id from shared_visits', '"Friends" still hides everything from a stranger');

reset role;
update users set visibility = 'everyone' where id = '00000000-0000-4000-8000-0000000000a3';
select pg_temp.sign_in('00000000-0000-4000-8000-0000000000a2');
select results_eq('select city_id from shared_visits', array[900000001], '"Everyone" shows a stranger the cities');

-- ---------- Hiding a friend from the boards ----------

select pg_temp.sign_in('00000000-0000-4000-8000-0000000000a3');
insert into board_hides (user_id, hidden_id) values
  ('00000000-0000-4000-8000-0000000000a3', '00000000-0000-4000-8000-0000000000a4');
select is((select count(*)::int from board_hides), 1, 'you can hide a friend from your boards');
select pg_temp.sign_in('00000000-0000-4000-8000-0000000000a4');
select is_empty('select user_id from board_hides', 'and the friend is not told');

-- ---------- Blocks ----------

select pg_temp.sign_in('00000000-0000-4000-8000-0000000000a3');
insert into blocks (blocker_id, blocked_id) values
  ('00000000-0000-4000-8000-0000000000a3', '00000000-0000-4000-8000-0000000000a4');
select is_empty('select status from friendships', 'blocking someone ends the friendship');
select results_eq('select username from people order by 1', array['test_ana', 'test_ben'],
  'the person who blocked can still see who is on their list');

select pg_temp.sign_in('00000000-0000-4000-8000-0000000000a4');
select is_empty('select city_id from shared_visits', 'someone blocked sees nothing, even with "Everyone" on');
select is_empty('select blocker_id from blocks', 'and is not told');
select throws_ok(
  $$ insert into friendships (requester_id, addressee_id) values
     ('00000000-0000-4000-8000-0000000000a4', '00000000-0000-4000-8000-0000000000a3') $$,
  '42501', null, 'and cannot ask again');

select * from finish();
rollback;
