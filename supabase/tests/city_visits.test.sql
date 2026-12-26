-- Counting miles automatically (B3): the city the app was opened in.

begin;
set local client_min_messages = warning;
create extension if not exists pgtap with schema extensions;
select plan(15);

-- Sets the sample data aside. The rollback at the end puts it back.
truncate users, cities, places, clips cascade;
delete from auth.users;

create function pg_temp.person(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000017' || lpad(n::text, 2, '0'))::uuid;
$$;
create function pg_temp.sign_in(n int) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', pg_temp.person(n), 'role', 'authenticated')::text, true);
$$;
create function pg_temp.be_server() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;

insert into auth.users (id, email) select pg_temp.person(n), 'visit' || n || '@example.com' from generate_series(1, 3) as n;
-- 1 and 2 are friends. 3 is 17.
insert into users (id, name, username, birth_date, sign_up_method, visibility)
  select pg_temp.person(n), 'Person ' || n, 'visit_' || n,
    (case when n = 3 then current_date - interval '17 years' else date '2000-01-01' end)::date, 'email', 'friends'
  from generate_series(1, 3) as n;
insert into friendships (requester_id, addressee_id, status) values (pg_temp.person(1), pg_temp.person(2), 'accepted');
insert into cities (id, name, country_code, country, latitude, longitude) values
  (1, 'Lisbon', 'PT', 'Portugal', 38.72, -9.14), (2, 'Porto', 'PT', 'Portugal', 41.15, -8.61), (3, 'Madrid', 'ES', 'Spain', 40.42, -3.70);

create function pg_temp.mine() returns table (city int, miles_known boolean) language sql as $$
  select city_id, miles_from_previous is not null from public.visits
  where user_id = pg_temp.person(1) and source = 'app-open' order by created_at;
$$;

select set_config('role', 'anon', true);
select throws_ok('select record_city_visit(1, true)', '42501', null, 'signed out: refused');
select pg_temp.sign_in(3);
select throws_ok('select record_city_visit(1, true)', '42501', 'not allowed under 18', 'under 18: refused');

select pg_temp.sign_in(1);
select lives_ok('select record_city_visit(1, true)', 'the first city');
select record_city_visit(1, true);
select record_city_visit(1, false);
select results_eq('select * from pg_temp.mine()', 'values (1, false)', 'opening the app there again, or sending it twice, adds nothing');
select record_city_visit(2, false);
select results_eq('select * from pg_temp.mine()', 'values (1, false), (2, true)', 'the next city is measured from the last');
select ok((select miles_from_previous between 165 and 175 from visits where city_id = 2 and user_id = pg_temp.person(1)), 'about 170 miles');
select ok((select bool_and(not is_over and not before_joining and days is null and over_on = current_date + 31) from visits), 'it counts for miles, and nobody is told they have left');
select throws_ok('select record_city_visit(99, false)', '23503', null, 'a city we do not know');

select pg_temp.sign_in(2);
select is_empty('select * from shared_visits where user_id = pg_temp.person(1)', 'a friend sees nothing meanwhile');

-- A month later, the app is opened in the same place again.
select pg_temp.be_server();
update visits set created_at = created_at - interval '20 days', over_on = over_on - 20 where user_id = pg_temp.person(1);
select pg_temp.sign_in(1);
select record_city_visit(2, false);
select ok((select bool_and(over_on = current_date + 31) from visits), 'still away: the whole journey waits longer');
select record_city_visit(2, true);
select results_eq('select * from pg_temp.mine()', 'values (1, false), (2, true), (2, false)', 'back again from the main city is a new visit');

select pg_temp.be_server();
update visits set over_on = current_date - 1 where user_id = pg_temp.person(1) and city_id = 1;
select pg_temp.sign_in(2);
select results_eq('select city_id from shared_visits where user_id = pg_temp.person(1)', 'values (1)', 'a friend sees a city once its month has passed, and not the others');

-- On a Strae trip.
select pg_temp.be_server();
insert into trips (id, owner_id, name, city_id, starts_on, ends_on)
  values ('00000000-0000-4000-8000-0000000017d1', pg_temp.person(1), 'Madrid', 3, current_date - 1, current_date + 2);
insert into trip_members (trip_id, user_id) values ('00000000-0000-4000-8000-0000000017d1', pg_temp.person(1)) on conflict do nothing;
select pg_temp.sign_in(1);
select record_city_visit(3, false);
select is((select count(*)::int from pg_temp.mine()), 3, 'a Strae trip counts its own miles');
select pg_temp.be_server();
update trips set starts_on = current_date - 9, ends_on = current_date - 2;
select pg_temp.sign_in(1);
select record_city_visit(3, false);
select is((select count(*)::int from pg_temp.mine()), 4, 'and once it is over, opening the app counts again');
select is((select cities from get_globe_counts(pg_temp.person(1))), 3, 'the globe has every city once');

select * from finish();
rollback;
