-- The promises the database keeps by itself, whatever a screen or function asks for: ages, clip
-- licenses and reviews, trip size, who may change what, and what is kept about a past trip.

begin;
set local client_min_messages = warning;
create extension if not exists pgtap with schema extensions;
select plan(54);

-- Sets the sample data aside. The rollback at the end puts it back.
truncate users, cities, places, clips cascade;
delete from auth.users;

create function pg_temp.sign_in(who uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', who, 'role', 'authenticated')::text, true);
$$;

insert into auth.users (id, email)
  select ('00000000-0000-4000-8000-0000000001' || lpad(n::text, 2, '0'))::uuid, 'rules' || n || '@example.com'
  from generate_series(1, 14) as n;

insert into users (id, name, username, birth_date, sign_up_method)
  select ('00000000-0000-4000-8000-0000000001' || lpad(n::text, 2, '0'))::uuid, 'Rules ' || n, 'rules_' || n, '1999-01-01', 'email'
  from generate_series(1, 12) as n;
-- Person 13 is 17 years old.
insert into users (id, name, username, birth_date, sign_up_method) values
  ('00000000-0000-4000-8000-000000000113', 'Teen', 'rules_teen', current_date - interval '17 years', 'email');

insert into cities (id, name, country_code, country, latitude, longitude) values
  (900000001, 'Testville', 'PT', 'Portugal', 38.7, -9.1);
insert into places (id, name, kind, city_id, latitude, longitude, overture_id) values
  ('00000000-0000-4000-8000-0000000000b1', 'Test Tower', 'sight', 900000001, 38.7, -9.1, 'test-tower'),
  ('00000000-0000-4000-8000-0000000000b2', 'Test Bar', 'nightlife', 900000001, 38.7, -9.1, 'test-bar');

-- ---------- Ages ----------

select throws_ok(
  $$ insert into users (id, birth_date, sign_up_method) values
     ('00000000-0000-4000-8000-000000000114', current_date - interval '15 years', 'email') $$,
  'P0001', 'not eligible', 'nobody under 16 can have an account');
select throws_ok(
  $$ update users set visibility = 'everyone' where username = 'rules_teen' $$,
  'P0001', 'not allowed under 18', 'under 18 cannot choose Everyone');

select pg_temp.sign_in('00000000-0000-4000-8000-000000000113');
select results_eq('select name from places', array['Test Tower'], 'under 18 never receives nightlife');
select throws_ok(
  $$ insert into visits (user_id, city_id, source, is_over) values
     ('00000000-0000-4000-8000-000000000113', 900000001, 'app-open', false) $$,
  '42501', null, 'nor is tracked');
select pg_temp.sign_in('00000000-0000-4000-8000-000000000101');
select is((select count(*)::int from places), 2, 'an adult sees both');

-- ---------- Your own account ----------

select lives_ok(
  $$ update users set name = 'New name', visibility = 'friends' where id = '00000000-0000-4000-8000-000000000101' $$,
  'people can change their name and who can see their globe');
select throws_ok('update users set birth_date = ''1990-01-01''', '42501', null, 'but not their birthday');
select throws_ok('update users set upload_tier = ''creator''', '42501', null, 'nor their upload tier');
select throws_ok('update users set phone_verified_at = now()', '42501', null, 'nor whether their phone is confirmed');
reset role;
select ok(
  (select vote and not plan_change and not message and not friend_request and not board and not suggestion
   from notification_settings where user_id = '00000000-0000-4000-8000-000000000101'),
  'only votes start with notifications on');

-- ---------- Clips ----------

insert into clips (id, source, uploader_id, status, caption, city_id, duration_seconds, video_playback_id, shows_nightlife, reviewed_at) values
  ('00000000-0000-4000-8000-0000000000f1', 'user-upload', '00000000-0000-4000-8000-000000000101', 'in-review', 'One',
   900000001, 20, 'test-1', false, now()),
  ('00000000-0000-4000-8000-0000000000f2', 'user-upload', '00000000-0000-4000-8000-000000000101', 'in-review', 'Two',
   900000001, 20, 'test-2', true, null);

select throws_ok(
  $$ update clips set status = 'live' where id = '00000000-0000-4000-8000-0000000000f1' $$,
  'P0001', 'a live clip needs an active license', 'a clip with no license cannot go live');
insert into licenses (clip_id, user_id, kind, terms_version, proof_method) values
  ('00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-000000000101', 'upload', 'test', 'accepted in the app'),
  ('00000000-0000-4000-8000-0000000000f2', '00000000-0000-4000-8000-000000000101', 'upload', 'test', 'accepted in the app');
select throws_ok(
  $$ update clips set status = 'live' where id = '00000000-0000-4000-8000-0000000000f2' $$,
  '23514', null, 'nor can one that no person has checked');
update clips set reviewed_at = now() where id = '00000000-0000-4000-8000-0000000000f2';
select lives_ok($$ update clips set status = 'live' where status = 'in-review' $$, 'with both, it goes live');

insert into clips (id, source, status, caption, video_playback_id) values
  ('00000000-0000-4000-8000-0000000000f3', 'strae-short', 'team-only', 'Not out yet', 'test-3');
select pg_temp.sign_in('00000000-0000-4000-8000-000000000102');
select is((select count(*)::int from clips), 2, 'only live clips can be seen');
select pg_temp.sign_in('00000000-0000-4000-8000-000000000113');
select results_eq('select caption from clips', array['One'], 'and under 18, none that show nightlife');

insert into interactions (user_id, clip_id, liked_at) values
  ('00000000-0000-4000-8000-000000000113', '00000000-0000-4000-8000-0000000000f1', now());
select is((select like_count from clips), 1, 'a like is counted');
update interactions set liked_at = null;
select is((select like_count from clips), 0, 'and taken off again');
select throws_ok(
  $$ insert into interactions (user_id, clip_id, liked_at) values
     ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-0000000000f1', now()) $$,
  '42501', null, 'nobody can like for someone else');

reset role;
update licenses set revoked_at = now() where clip_id = '00000000-0000-4000-8000-0000000000f1';
select is((select status::text from clips where id = '00000000-0000-4000-8000-0000000000f1'), 'removed',
  'when its only license is withdrawn, a clip comes down');

-- ---------- Trips ----------

select pg_temp.sign_in('00000000-0000-4000-8000-000000000101');
select lives_ok(
  $$ insert into trips (id, owner_id, name, city_id) values
     ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-000000000101', 'Trip', 900000001) returning id $$,
  'anyone can start a trip');
reset role;
insert into trip_members (trip_id, user_id, joined_at)
  select '00000000-0000-4000-8000-0000000000c1',
         ('00000000-0000-4000-8000-0000000001' || lpad(n::text, 2, '0'))::uuid, now() + n * interval '1 minute'
  from generate_series(2, 12) as n;
select throws_ok(
  $$ insert into trip_members (trip_id, user_id) values
     ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-000000000113') $$,
  'P0001', 'trip is full', 'a trip holds 12 people');

select pg_temp.sign_in('00000000-0000-4000-8000-000000000102');
select lives_ok($$ update trips set name = 'Renamed' $$, 'any member can rename the trip');
select throws_ok(
  $$ update trips set starts_on = '2027-05-01', ends_on = '2027-05-03' $$,
  '42501', 'only the owner or a contributor can change the dates or budget', 'but not its dates');
select throws_ok(
  $$ insert into trip_items (trip_id, place_id, day, starts_at, ends_at, reason) values
     ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000b1', '2027-05-01', '09:00', '10:00', 'x') $$,
  '42501', null, 'and nobody can put in a stop our code has not checked');
select throws_ok(
  $$ insert into chat_messages (id, trip_id, sender_id, kind, body) values
     (gen_random_uuid(), '00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-000000000103', 'message', 'x') $$,
  '42501', null, 'or write as someone else');
select throws_ok(
  $$ insert into chat_messages (id, trip_id, sender_id, kind, body) values
     (gen_random_uuid(), '00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-000000000102', 'suggestion', 'x') $$,
  '42501', null, 'or as Strae');
select lives_ok(
  $$ insert into chat_messages (id, trip_id, sender_id, kind, body) values
     (gen_random_uuid(), '00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-000000000102', 'message', 'x') $$,
  'but they can write as themselves');

select pg_temp.sign_in('00000000-0000-4000-8000-000000000104');
insert into blocks (blocker_id, blocked_id) values
  ('00000000-0000-4000-8000-000000000104', '00000000-0000-4000-8000-000000000102');
select is((select count(*)::int from chat_messages), 1, 'a block changes nothing in the chat of a trip two people share');
select pg_temp.sign_in('00000000-0000-4000-8000-000000000102');

select throws_ok(
  $$ update trips set owner_id = '00000000-0000-4000-8000-000000000102' $$,
  '42501', 'only the owner can hand over the trip', 'a member cannot take the trip over');
select throws_ok(
  $$ update trip_members set is_contributor = true where user_id = '00000000-0000-4000-8000-000000000102' $$,
  '42501', 'only the owner can choose contributors', 'or make themselves a contributor');

select throws_ok(
  $$ update trips set budget_amount = 500, budget_currency = 'USD' $$,
  '42501', 'only the owner or a contributor can change the dates or budget', 'or change the group''s budget');

select pg_temp.sign_in('00000000-0000-4000-8000-000000000101');
select lives_ok(
  $$ update trip_members set is_contributor = true where user_id = '00000000-0000-4000-8000-000000000103' $$,
  'the owner can choose a contributor');
select throws_ok(
  $$ update trip_members set vote_notifications = false where user_id = '00000000-0000-4000-8000-000000000103' $$,
  '42501', 'only you can change your own settings', 'but not change that person''s settings');
select throws_ok(
  $$ update trips set owner_id = '00000000-0000-4000-8000-000000000113' $$,
  '42501', 'the new owner must be on the trip', 'the owner cannot hand the trip to someone who is not on it');

select pg_temp.sign_in('00000000-0000-4000-8000-000000000103');
select lives_ok(
  $$ update trips set starts_on = '2027-05-01', ends_on = '2027-05-03' $$, 'a contributor can change the dates');
select lives_ok(
  $$ update trips set budget_amount = 800, budget_currency = 'USD' $$, 'and the group''s budget');
select throws_ok(
  $$ update trips set owner_id = '00000000-0000-4000-8000-000000000103' $$,
  '42501', 'only the owner can hand over the trip', 'but not take the trip over');
select throws_ok(
  $$ update trip_members set is_contributor = true where user_id = '00000000-0000-4000-8000-000000000104' $$,
  '42501', 'only the owner can choose contributors', 'or choose other contributors');
delete from trips;
select is((select count(*)::int from trips), 1, 'or delete it');

select pg_temp.sign_in('00000000-0000-4000-8000-000000000101');
select lives_ok(
  $$ update trips set owner_id = '00000000-0000-4000-8000-000000000104' $$, 'the owner can hand the trip to another member');
select throws_ok(
  $$ update trips set starts_on = null, ends_on = null $$,
  '42501', 'only the owner or a contributor can change the dates or budget', 'and is then an ordinary member');
select pg_temp.sign_in('00000000-0000-4000-8000-000000000104');
select lives_ok(
  $$ update trips set owner_id = '00000000-0000-4000-8000-000000000101' $$, 'the new owner can hand it back');

reset role;
insert into trip_polls (trip_id, place_id, kind) values
  ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000b1', 'add');
select throws_ok(
  $$ insert into trip_polls (trip_id, place_id, kind) values
     ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000b1', 'add') $$,
  '23505', null, 'one place has one open vote at a time');

insert into trips (id, owner_id, name, city_id) values
  ('00000000-0000-4000-8000-0000000000c2', '00000000-0000-4000-8000-000000000105', 'Second trip', 900000001);
insert into trip_members (trip_id, user_id, joined_at) values
  ('00000000-0000-4000-8000-0000000000c2', '00000000-0000-4000-8000-000000000106', now() + interval '1 minute');
select pg_temp.sign_in('00000000-0000-4000-8000-000000000105');
delete from trip_members where trip_id = '00000000-0000-4000-8000-0000000000c2' and user_id = '00000000-0000-4000-8000-000000000105';
reset role;
select is((select owner_id from trips where name = 'Second trip'), '00000000-0000-4000-8000-000000000106'::uuid,
  'when the owner leaves, the trip passes to whoever joined first');
delete from trips where name = 'Second trip';

delete from auth.users where id = '00000000-0000-4000-8000-000000000101';
select is((select owner_id from trips), '00000000-0000-4000-8000-000000000102'::uuid,
  'when the owner deletes their account, the trip passes to whoever joined first');
delete from trip_members;
select is_empty('select id from trips', 'and a trip with nobody left is deleted');

-- ---------- Mapbox IDs ----------

select lives_ok(
  $$ update places set mapbox_id = 'test-mapbox' $$,
  'the server can save a Mapbox ID, and two copies of one place can share it');
select throws_ok(
  $$ update places set mapbox_id = '' where overture_id = 'test-tower' $$,
  '23514', null, 'but not an empty one');
select pg_temp.sign_in('00000000-0000-4000-8000-000000000102');
select is((select mapbox_id from places where name = 'Test Tower'), 'test-mapbox', 'someone signed in can read it');
select throws_ok(
  $$ update places set mapbox_id = 'other' where name = 'Test Tower' $$,
  '42501', null, 'but not change it');
reset role;

-- ---------- Past trips and prices ----------

select throws_ok(
  $$ insert into past_trips (user_id, name, added_from, month, starts_on, ends_on) values
     ('00000000-0000-4000-8000-000000000102', 'x', 'photos', '2024-05', '2024-05-01', '2024-05-04') $$,
  '23514', null, 'a trip found in photos cannot keep its exact dates');
select throws_ok(
  $$ update places set cost_amount = 12, cost_currency = 'EUR' where overture_id = 'test-tower' $$,
  '23514', null, 'no price without the day it was checked');
select is_empty(
  $$ select table_name, column_name from information_schema.columns
     where table_schema = 'public' and column_name ~ 'commission|revenue|earning|payout|affiliate|bookable' $$,
  'nothing about commission, revenue or earnings sits where ranking and the planner can read');

select is_empty(
  $$ select proname from pg_proc where pronamespace = 'public'::regnamespace and has_function_privilege('anon', oid, 'execute') $$,
  'no function can be called without signing in');

select * from finish();
rollback;
