-- Past trips (B3): saving them whole, miles, when friends may see them, and finished Strae trips.

begin;
set local client_min_messages = warning;
create extension if not exists pgtap with schema extensions;
select plan(32);

-- Sets the sample data aside. The rollback at the end puts it back.
truncate users, cities, places, clips cascade;
delete from auth.users;

create function pg_temp.person(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000004' || lpad(n::text, 2, '0'))::uuid;
$$;
create function pg_temp.sign_in(n int) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', pg_temp.person(n), 'role', 'authenticated')::text, true);
$$;
create function pg_temp.be_server() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.trip(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000004d' || n)::uuid;
$$;
create function pg_temp.month(ago int) returns text language sql as $$
  select to_char((now() at time zone 'utc') - make_interval(months => ago), 'YYYY-MM');
$$;

insert into auth.users (id, email) select pg_temp.person(n), 'past' || n || '@example.com' from generate_series(1, 3) as n;
-- Person 1 joined four months ago.
insert into users (id, name, username, birth_date, sign_up_method, visibility, created_at)
  select pg_temp.person(n), 'Past ' || n, 'past_' || n, '1999-01-01', 'email', 'friends', now() - interval '4 months'
  from generate_series(1, 3) as n;
insert into friendships (requester_id, addressee_id, status) values (pg_temp.person(1), pg_temp.person(2), 'accepted');
insert into cities (id, name, country_code, country, latitude, longitude) values
  (900000001, 'Lisbon', 'PT', 'Portugal', 38.725, -9.15),
  (900000002, 'Porto', 'PT', 'Portugal', 41.148, -8.611),
  (900000003, 'Kyoto', 'JP', 'Japan', 35.021, 135.754);

create temp table mine (id uuid, position bigint generated always as identity);
grant all on mine to authenticated;

-- ---------- Saving ----------

select pg_temp.sign_in(1);
insert into mine (id) select * from add_past_trips(jsonb_build_array(
  jsonb_build_object('name', 'Portugal', 'added_from', 'photos', 'month', '2020-05', 'stops',
    '[{"city_id": 900000001, "days": 4}, {"city_id": 900000002, "days": 3}, {"city_id": 900000001, "days": 1}]'::jsonb),
  jsonb_build_object('name', 'Kyoto', 'added_from', 'by-hand', 'month', null, 'stops', '[{"city_id": 900000003, "days": null}]'::jsonb),
  jsonb_build_object('name', 'Lately', 'added_from', 'by-hand', 'month', pg_temp.month(3), 'stops',
    '[{"city_id": 900000001, "days": 2}, {"city_id": 900000002, "days": 2}]'::jsonb)));
select results_eq('select p.name from mine m join past_trips p using (id) order by m.position',
  array['Portugal', 'Kyoto', 'Lately'], 'trips are saved in order');
select results_eq(
  $$ select position::int, city_id, days::int, source::text from visits where past_trip_id = (select id from mine where position = 1) order by 1 $$,
  $$ values (1, 900000001, 4, 'photos'), (2, 900000002, 3, 'photos'), (3, 900000001, 1, 'photos') $$, 'with their cities, in order');
select results_eq(
  $$ select miles_from_previous between 165 and 175 from visits where past_trip_id = (select id from mine where position = 1) order by position $$,
  $$ values (null::boolean), (true), (true) $$, 'and the straight miles between them, Lisbon to Porto being about 170');
select results_eq(
  $$ select distinct p.name, v.before_joining from past_trips p join visits v on v.past_trip_id = p.id order by 1 $$,
  $$ values ('Kyoto', true), ('Lately', false), ('Portugal', true) $$, 'only a trip since joining can count for miles');
select throws_ok($$ select add_past_trips('[{"name": "x", "added_from": "strae", "stops": [{"city_id": 900000001}]}]') $$,
  '22023', null, 'nobody can claim a trip was planned in Strae');
select throws_ok($$ select add_past_trips('[{"name": "x", "stops": [{"city_id": 900000001}]}]') $$, '22023', null, 'or leave out where it came from');
select throws_ok($$ select add_past_trips('[{"name": "x", "added_from": "by-hand", "stops": []}]') $$, '22023', null, 'a trip needs a city');
select throws_ok($$ select add_past_trips('[{"name": "x", "added_from": "by-hand"}]') $$, '22023', null, 'and not nothing at all');
select throws_ok($$ select add_past_trips('[{"name": "x", "added_from": "by-hand", "month": "2999-01", "stops": [{"city_id": 900000001}]}]') $$,
  '22023', null, 'and cannot be in the future');
select throws_ok($$ select add_past_trips('[{"name": "Fine", "added_from": "by-hand", "stops": [{"city_id": 900000001}]},
  {"name": "Bad", "added_from": "by-hand", "stops": [{"city_id": 1}]}]') $$, '23503', null, 'one bad city');
select is((select count(*)::int from past_trips), 3, 'and none of them are saved');

-- ---------- When friends may see them (rule 15) ----------

select add_past_trips(jsonb_build_array(jsonb_build_object('name', 'Now', 'added_from', 'photos', 'month', pg_temp.month(0),
  'stops', '[{"city_id": 900000003, "days": 3}]'::jsonb)));
select replace_past_trip((select id from mine where position = 2), '{"name": "Kyoto", "stops": [{"city_id": 900000002}]}');
select results_eq($$ select is_over from visits v join past_trips p on p.id = v.past_trip_id where p.name = 'Now' $$,
  array[false], 'a trip this month may not be over');
select pg_temp.sign_in(2);
select results_eq('select city_id from shared_visits order by 1', array[900000001, 900000002], 'so a friend does not see it yet');
select pg_temp.be_server();
select is((select over_on from visits v join past_trips p on p.id = v.past_trip_id where p.name = 'Now'),
  (date_trunc('month', now() at time zone 'utc') + interval '1 month')::date + 3, 'it counts as over once the month and its days have passed');
update visits set over_on = (now() - interval '12 hours')::date where not is_over;
select pg_temp.sign_in(2);
select is((select count(*)::int from shared_visits), 3, 'and then the friend sees it, with nothing else needed');
select pg_temp.sign_in(3);
select is_empty('select * from shared_visits', 'a stranger never does');
select throws_ok(format('select replace_past_trip(%L, %L)', (select id from mine limit 1), '{"name": "x", "stops": [{"city_id": 900000001}]}'),
  '42501', 'not found', 'or changes it');

-- ---------- Correcting ----------

select pg_temp.sign_in(1);
select replace_past_trip((select id from mine where position = 1),
  '{"name": "Porto only", "added_from": "by-hand", "month": "2020-06", "stops": [{"city_id": 900000002, "days": 3}]}');
select results_eq(
  $$ select p.name, p.added_from::text, p.month, count(*)::int from past_trips p join visits v on v.past_trip_id = p.id
     where p.id = (select id from mine where position = 1) group by 1, 2, 3 $$,
  $$ values ('Porto only', 'photos', '2020-06', 1) $$, 'a corrected trip is saved whole, and still says it came from photos');

-- ---------- Finished Strae trips ----------

select pg_temp.be_server();
insert into trips (id, owner_id, name, city_id, starts_on, ends_on, starts_from_city_id) values
  (pg_temp.trip(1), pg_temp.person(1), 'Ended', 900000002, current_date - 10, current_date - 7, 900000001),
  (pg_temp.trip(2), pg_temp.person(1), 'Under way', 900000003, current_date - 1, current_date + 1, null),
  (pg_temp.trip(3), pg_temp.person(1), 'No dates', 900000003, null, null, null),
  (pg_temp.trip(4), pg_temp.person(1), 'From home', 900000003, current_date - 6, current_date - 5, null);
update trip_members set joined_at = now() - interval '20 days';
insert into trip_members (trip_id, user_id) values (pg_temp.trip(1), pg_temp.person(3));
insert into trip_legs (trip_id, position, mode, from_city_id, to_city_id, day, departs_at, arrives_at) values
  (pg_temp.trip(1), 1, 'train', 900000001, 900000002, current_date - 10, '09:00', '12:00');
select pg_temp.sign_in(1);
select is((select count(*)::int from add_finished_trips()), 2, 'trips that have ended go on the globe');
select results_eq(
  $$ select p.name, p.starts_on, p.ends_on, v.city_id, v.days::int, v.is_over, v.before_joining, v.travel_mode::text, v.miles_from_previous between 165 and 175
     from past_trips p join visits v on v.past_trip_id = p.id where p.trip_id is not null order by 2 $$,
  $$ values ('Ended', current_date - 10, current_date - 7, 900000002, 4, true, false, 'train', true),
            ('From home', current_date - 6, current_date - 5, 900000003, 2, true, false, null, null::boolean) $$,
  'with their dates, days, and miles from the city they say they start in, but never from home');
select is((select count(*)::int from add_finished_trips()), 0, 'once each');
select replace_past_trip((select id from past_trips where name = 'Ended'),
  '{"name": "Renamed", "month": "2001-01", "stops": [{"city_id": 900000002, "days": 4}, {"city_id": 900000001, "days": 1}]}');
select results_eq(
  $$ select p.added_from::text, p.starts_on, p.month = '2001-01', v.travel_mode::text, v.miles_from_previous between 165 and 175
     from past_trips p join visits v on v.past_trip_id = p.id where p.name = 'Renamed' order by v.position $$,
  $$ values ('strae', current_date - 10, false, 'train', true), ('strae', current_date - 10, false, null, true) $$,
  'renaming one keeps its dates, how they came and its miles');
delete from past_trips where name = 'Renamed';
select is((select count(*)::int from add_finished_trips()), 0, 'one that was removed does not come back');
select throws_ok($$ update trip_members set past_trip_added_at = null $$, '42501', null, 'and the app cannot reset that');
select pg_temp.sign_in(3);
select is((select count(*)::int from add_finished_trips()), 0, 'joining after a trip ended does not count as having been');
select pg_temp.be_server();
update trips set starts_on = (now() - interval '12 hours')::date - 1, ends_on = (now() - interval '12 hours')::date where id = pg_temp.trip(2);
select pg_temp.sign_in(1);
select is((select count(*)::int from add_finished_trips()), 0, 'on its last day a trip is still under way');

-- ---------- Signed out ----------

select pg_temp.be_server();
select set_config('role', 'anon', true);
select throws_ok($$ select add_past_trips('[]') $$, '42501', 'permission denied for function add_past_trips', 'signed out: no adding');
select throws_ok($$ select replace_past_trip(gen_random_uuid(), '{}') $$, '42501', 'permission denied for function replace_past_trip', 'no changing');
select throws_ok($$ select add_finished_trips() $$, '42501', 'permission denied for function add_finished_trips', 'no finished trips');
select pg_temp.sign_in(1);
select throws_ok($$ select private.save_stops(gen_random_uuid(), '[]') $$, '42501', null, 'and nobody can call the inner step directly');
select throws_ok($$ select add_past_trips((select jsonb_agg('{}'::jsonb) from generate_series(1, 501))) $$, '22023', 'send up to 500 trips', 'or send a flood');
select lives_ok($$ select add_past_trips('[]') $$, 'an empty import is fine');

select * from finish();
rollback;
