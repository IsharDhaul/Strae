-- Your data (B9): the copy someone can download, and the report queue only we can use.

begin;
set local client_min_messages = warning;
create extension if not exists pgtap with schema extensions;
select plan(25);

-- Sets the sample data aside. The rollback at the end puts it back.
truncate users, cities, places, clips cascade;
delete from auth.users;

create function pg_temp.person(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000010' || lpad(n::text, 2, '0'))::uuid;
$$;
create function pg_temp.sign_in(n int) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', pg_temp.person(n), 'role', 'authenticated')::text, true);
$$;
create function pg_temp.be_server() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;

insert into auth.users (id, email) select pg_temp.person(n), 'data' || n || '@example.com' from generate_series(1, 4) as n;
insert into users (id, name, username, birth_date, sign_up_method)
  select pg_temp.person(n), 'Name' || n, 'data_' || n, '1999-01-01', 'email' from generate_series(1, 3) as n;
insert into cities (id, name, country_code, country, latitude, longitude) values (900000001, 'Testville', 'PT', 'Portugal', 1, 1);
insert into friendships (requester_id, addressee_id, status) values (pg_temp.person(1), pg_temp.person(2), 'accepted');
insert into trips (id, owner_id, name, city_id) values ('00000000-0000-4000-8000-0000000010d1', pg_temp.person(1), 'Group', 900000001);
insert into trip_members (trip_id, user_id) values ('00000000-0000-4000-8000-0000000010d1', pg_temp.person(2));
insert into chat_messages (id, trip_id, sender_id, kind, body) values
  ('00000000-0000-4000-8000-0000000010e1', '00000000-0000-4000-8000-0000000010d1', pg_temp.person(1), 'message', 'My words'),
  ('00000000-0000-4000-8000-0000000010e2', '00000000-0000-4000-8000-0000000010d1', pg_temp.person(2), 'message', 'Their words');
insert into visits (user_id, city_id, source, is_over) values (pg_temp.person(1), 900000001, 'by-hand', true), (pg_temp.person(2), 900000001, 'by-hand', true);
insert into clips (id, source, uploader_id, status, caption, confirmed_ownership_at) values
  ('00000000-0000-4000-8000-0000000010c1', 'user-upload', pg_temp.person(3), 'in-review', 'Bad clip', now());

-- ---------- The copy ----------

select pg_temp.sign_in(1);
create temp table copy as select export_my_data() as data;
select is((select data -> 'account' ->> 'username' from copy), 'data_1', 'the copy has your account');
select is((select data -> 'sign_in' ->> 'email' from copy), 'data1@example.com', 'and how you sign in');
select is((select data -> 'visits' -> 0 ->> 'city' from copy), 'Testville', 'cities by name');
select is((select jsonb_array_length(data -> 'visits') from copy), 1, 'only yours');
select is((select data -> 'messages' -> 0 ->> 'text' from copy), 'My words', 'what you wrote');
select unalike((select data::text from copy), '%Their words%', 'never what others wrote');
select is((select data -> 'friends' -> 0 ->> 'username' from copy), 'data_2', 'friends by username');
select unalike((select data::text from copy), '%Name2%', 'and nothing else about them');
select unalike((select data::text from copy), '%data2@example.com%', 'least of all how they sign in');
select is((select data -> 'rankings' from copy), '[]', 'an empty list where there is nothing');
select pg_temp.sign_in(4);
select throws_ok('select export_my_data()', '42501', 'signed out', 'no account, no copy');
select pg_temp.be_server();
-- A new table about people fails here until someone decides whether the copy needs it. booking_options
-- only has who of us checked a match, so it is not in the copy.
select results_eq(
  $$ select distinct conrelid::regclass::text from pg_constraint
     where contype = 'f' and confrelid = 'public.users'::regclass order by 1 $$,
  $$ select unnest(array['blocks', 'board_hides', 'chat_messages', 'clip_place_flags', 'clips', 'comparisons', 'consents',
     'contact_lookups', 'creators', 'finance.booking_clicks', 'finance.booking_options', 'follows', 'friendships', 'interactions', 'licenses', 'notification_settings', 'notifications',
     'past_trips', 'plan_runs', 'poll_votes', 'push_tokens', 'rankings', 'reports', 'story_cards', 'strikes', 'taste_profiles',
     'trip_ideas', 'trip_invites', 'trip_members', 'trip_polls', 'trips', 'visits', 'want_to']) order by 1 $$,
  'every table about people is in the copy, or was left out on purpose');

-- ---------- Reports ----------

select pg_temp.sign_in(1);
insert into reports (reporter_id, clip_id, reason, note) values (pg_temp.person(1), '00000000-0000-4000-8000-0000000010c1', 'scam', 'look');
insert into reports (reporter_id, message_id, reason) values (pg_temp.person(1), '00000000-0000-4000-8000-0000000010e2', 'harassment');
select throws_ok('select * from private.report_queue', '42501', null, 'the app cannot see the queue');
select throws_ok($$ select private.handle_report(gen_random_uuid(), 'x') $$, '42501', null, 'or close a report');
select pg_temp.sign_in(2);
insert into reports (reporter_id, clip_id, reason) values (pg_temp.person(2), '00000000-0000-4000-8000-0000000010c1', 'scam');
select set_config('role', 'service_role', true);
select results_eq('select about, person_id, open_reports, strikes_so_far, message from private.report_queue order by about, reason',
  $$ values ('clip', pg_temp.person(3), 2::bigint, 0::bigint, null), ('clip', pg_temp.person(3), 2::bigint, 0::bigint, null),
            ('message', pg_temp.person(2), 1::bigint, 0::bigint, 'Their words') $$, 'the queue says who and what it is about');
create temp table one as select id from private.report_queue where about = 'clip' limit 1;
create temp table said as select id from private.report_queue where about = 'message';
select throws_ok($$ select private.handle_report((select id from one), ' ') $$, '22023', null, 'a report needs a decision');
select throws_ok($$ select private.handle_report((select id from one), 'x', strike => 'ban') $$, '22023', null, 'and only a strike or a warning');
select throws_ok($$ select private.handle_report((select id from said), 'x', take_down => true) $$, '22023', null, 'a message is not a clip');
select lives_ok($$ select private.handle_report((select id from one), 'It was a scam', take_down => true, strike => 'strike') $$, 'we can take a clip down');
select results_eq('select status::text, status_reason from clips', $$ values ('removed', 'It was a scam') $$, 'with the reason');
select results_eq('select user_id, is_warning, reason from strikes', $$ values (pg_temp.person(3), false, 'It was a scam') $$, 'and one strike');
select is((select count(*)::int from private.report_queue), 1, 'both reports about it are closed');
select throws_ok($$ select private.handle_report((select id from one), 'again', strike => 'strike') $$, 'P0002', null, 'and cannot count twice');
select private.handle_report((select id from said), 'Be kind', strike => 'warning');
select is((select count(*)::int from strikes where user_id = pg_temp.person(2) and is_warning), 1, 'a message can bring a warning to whoever sent it');
select pg_temp.be_server();
select set_config('role', 'anon', true);
select throws_ok('select export_my_data()', '42501', 'permission denied for function export_my_data', 'signed out: no copy');

select * from finish();
rollback;
