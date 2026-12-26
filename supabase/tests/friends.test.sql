-- Friends (B4): the counts others may see, and finding friends from contacts.

begin;
set local client_min_messages = warning;
create extension if not exists pgtap with schema extensions;
select plan(20);

-- Sets the sample data aside. The rollback at the end puts it back.
truncate users, cities, places, clips cascade;
delete from auth.users;
delete from config;

create function pg_temp.person(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000007' || lpad(n::text, 2, '0'))::uuid;
$$;
create function pg_temp.sign_in(n int) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', pg_temp.person(n), 'role', 'authenticated')::text, true);
$$;
create function pg_temp.be_server() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.hash(phone text) returns text language sql as $$
  select encode(sha256(convert_to(phone, 'UTF8')), 'hex');
$$;

-- 1 is looking. 2 is a friend, 3 a stranger who shares with friends, 4 has blocked 1, 5 never confirmed.
insert into auth.users (id, email, phone, phone_confirmed_at)
  select pg_temp.person(n), 'friends' || n || '@example.com', '1202555010' || n, case when n <> 5 then now() end
  from generate_series(1, 5) as n;
insert into users (id, name, username, birth_date, sign_up_method, visibility, phone_verified_at)
  select pg_temp.person(n), 'Friends ' || n, 'friends_' || n, '1999-01-01', 'phone', 'friends', case when n <> 5 then now() end
  from generate_series(1, 5) as n;
insert into friendships (requester_id, addressee_id, status) values (pg_temp.person(1), pg_temp.person(2), 'accepted');
insert into blocks (blocker_id, blocked_id) values (pg_temp.person(4), pg_temp.person(1));
insert into cities (id, name, country_code, country, latitude, longitude) values
  (900000001, 'Lisbon', 'PT', 'Portugal', 38.7, -9.1), (900000002, 'Porto', 'PT', 'Portugal', 41.1, -8.6),
  (900000003, 'Kyoto', 'JP', 'Japan', 35, 135.7);
insert into visits (user_id, city_id, days, source, is_over, over_on) values
  (pg_temp.person(2), 900000001, 3, 'by-hand', true, null), (pg_temp.person(2), 900000001, 2, 'by-hand', true, null),
  (pg_temp.person(2), 900000002, null, 'by-hand', false, current_date - 5),
  (pg_temp.person(2), 900000003, 9, 'by-hand', false, current_date + 5),
  (pg_temp.person(3), 900000003, null, 'by-hand', true, null);

-- ---------- Counts ----------

select pg_temp.sign_in(1);
select results_eq(format('select * from get_globe_counts(%L)', pg_temp.person(2)), 'values (2, 1, 5)',
  'a friend sees counts, without the place someone may still be in');
select is_empty(format('select * from get_globe_counts(%L)', pg_temp.person(3)), 'a stranger sees none');
select results_eq(format('select * from get_globe_counts(%L)', pg_temp.person(1)), 'values (0, 0, null::int)', 'days away is a dash, not zero, when none are known');
select pg_temp.sign_in(2);
select results_eq(format('select * from get_globe_counts(%L)', pg_temp.person(2)), 'values (3, 2, 14)', 'your own counts have everything');
update users set visibility = 'only-me';
select pg_temp.sign_in(1);
select is_empty(format('select * from get_globe_counts(%L)', pg_temp.person(2)), '"Only you" hides them from a friend');

-- ---------- Contacts ----------

select results_eq(
  $$ select username from match_contacts(array[pg_temp.hash('+12025550102'), pg_temp.hash('+12025550103'), pg_temp.hash('+12025550199')]) $$,
  array['friends_2', 'friends_3'], 'people whose number you have are found');
select is_empty($$ select * from match_contacts(array[pg_temp.hash('+12025550101')]) $$, 'but not yourself');
select is_empty($$ select * from match_contacts(array[pg_temp.hash('+12025550104')]) $$, 'nor someone who blocked you');
select is_empty($$ select * from match_contacts(array[pg_temp.hash('+12025550105')]) $$, 'nor a number nobody has confirmed');
select is_empty($$ select * from match_contacts(array['+12025550102']) $$, 'a plain number matches nothing');
select is_empty($$ select * from match_contacts('{}') $$, 'nor does an empty list');
select is_empty($$ select * from match_contacts(null) $$, 'or none');
select columns_are('contact_lookups', array['user_id', 'day', 'numbers'], 'only how many numbers is kept, never which');
select throws_ok('select * from contact_lookups', '42501', null, 'and the app cannot read or reset that');
select pg_temp.be_server();
select is((select numbers from contact_lookups where user_id = pg_temp.person(1)), 7, 'every number sent counts');
insert into config (key, value) values ('contact_lookups_per_day', '8');
select pg_temp.sign_in(1);
select lives_ok($$ select * from match_contacts(array['x']) $$, 'up to the limit');
select throws_ok($$ select * from match_contacts(array['x']) $$, 'P0001', 'too many tries', 'and no more that day');
select pg_temp.be_server();
update contact_lookups set day = current_date - 1;
select pg_temp.sign_in(1);
select lives_ok($$ select * from match_contacts(array['x']) $$, 'the next day starts again');

select pg_temp.be_server();
select set_config('role', 'anon', true);
select throws_ok($$ select * from match_contacts(array['x']) $$, '42501', 'permission denied for function match_contacts', 'signed out: no contacts');
select throws_ok($$ select * from get_globe_counts(gen_random_uuid()) $$, '42501', 'permission denied for function get_globe_counts', 'and no counts');

select * from finish();
rollback;
