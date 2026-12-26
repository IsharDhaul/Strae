-- Been (B7): ranking, scores that come only from the order, and the boards.

begin;
set local client_min_messages = warning;
create extension if not exists pgtap with schema extensions;
select plan(41);

-- Sets the sample data aside. The rollback at the end puts it back.
delete from auth.users;
truncate users, cities, places, clips cascade;

create function pg_temp.person(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000008' || lpad(n::text, 2, '0'))::uuid;
$$;
create function pg_temp.sign_in(n int) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', pg_temp.person(n), 'role', 'authenticated')::text, true);
$$;
create function pg_temp.be_server() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
-- City n in the asker's own order.
create function pg_temp.ranked() returns text language sql as $$
  select string_agg((city_id - 900000000)::text || ':' || score, ' ' order by position) from public.rankings where kind = 'city' and user_id = auth.uid();
$$;
create function pg_temp.id_of(n int) returns uuid language sql as $$
  select id from public.rankings where city_id = 900000000 + n and user_id = auth.uid();
$$;
create function pg_temp.board(measure text, audience text) returns text language sql as $$
  select string_agg(place || ' ' || username || ' ' || value || case when is_me then '*' else '' end, ', ') from get_board(measure, audience);
$$;

-- 1 is ranking. 2 and 3 are friends, 3 shares with nobody. 4 and 5 chose Everyone. 6 is 17 and a friend.
insert into auth.users (id, email) select pg_temp.person(n), 'rankings' || n || '@example.com' from generate_series(1, 6) as n;
insert into users (id, name, username, birth_date, sign_up_method, visibility)
  select pg_temp.person(n), 'P' || n, 'rank_' || n, case n when 6 then (current_date - interval '17 years')::date else '1999-01-01' end, 'email',
         case when n in (4, 5) then 'everyone' when n = 3 then 'only-me' else 'friends' end::visibility
  from generate_series(1, 6) as n;
insert into friendships (requester_id, addressee_id, status) values
  (pg_temp.person(1), pg_temp.person(2), 'accepted'), (pg_temp.person(3), pg_temp.person(1), 'accepted'),
  (pg_temp.person(1), pg_temp.person(6), 'accepted'), (pg_temp.person(5), pg_temp.person(1), 'requested');
insert into cities (id, name, country_code, country, latitude, longitude)
  select 900000000 + n, 'City ' || n, case when n < 5 then 'PT' else 'JP' end, 'x', 1, n from generate_series(1, 6) as n;
insert into past_trips (id, user_id, name, added_from) values
  ('00000000-0000-4000-8000-0000000008d1', pg_temp.person(1), 'Mine', 'by-hand'),
  ('00000000-0000-4000-8000-0000000008d2', pg_temp.person(2), 'Theirs', 'by-hand');
insert into visits (user_id, past_trip_id, city_id, days, source, is_over, before_joining, travel_mode)
  select pg_temp.person(1), '00000000-0000-4000-8000-0000000008d1', 900000000 + n, 2, 'by-hand', n <> 5, true, case when n = 1 then 'plane' end::transport_mode
  from generate_series(1, 5) as n;
insert into visits (user_id, city_id, days, source, is_over, before_joining, travel_mode) values
  (pg_temp.person(2), 900000001, 30, 'by-hand', true, true, null),
  (pg_temp.person(3), 900000001, 30, 'by-hand', true, false, null),
  (pg_temp.person(4), 900000001, 4, 'by-hand', true, false, 'plane'),
  (pg_temp.person(4), 900000002, 4, 'by-hand', true, true, 'plane'),
  (pg_temp.person(5), 900000003, 5, 'by-hand', true, false, null),
  (pg_temp.person(5), 900000006, 5, 'by-hand', false, false, null);

-- ---------- Ranking ----------

select pg_temp.sign_in(1);
select lives_ok($$ select save_ranking('loved', 1, city_id => 900000001) $$, 'a city you have been to can be ranked');
select is(pg_temp.ranked(), '1:8.4', 'alone, it scores the middle of Loved');
select save_ranking('loved', 1, city_id => 900000002,
  answers => jsonb_build_array(jsonb_build_object('ranking_id', pg_temp.id_of(1), 'answer', 'new-one')));
select save_ranking('not-for-me', 1, city_id => 900000003);
select save_ranking('fine', 9, city_id => 900000004);
select is(pg_temp.ranked(), '2:9.2 1:7.5 4:5.0 3:1.7', 'the order gives the scores, Loved above Fine above Not for me');
select results_eq('select winner_id, loser_id, is_tie from comparisons',
  $$ values (pg_temp.id_of(2), pg_temp.id_of(1), false) $$, 'and the answers are kept');
select save_ranking('loved', 2, city_id => 900000002,
  answers => jsonb_build_array(jsonb_build_object('ranking_id', pg_temp.id_of(1), 'answer', 'other-one')));
select is(pg_temp.ranked(), '1:9.2 2:7.5 4:5.0 3:1.7', 'ranking it again moves it');
select is((select count(*)::int from comparisons where winner_id = pg_temp.id_of(1)), 1, 'with the other as the winner');
select throws_ok($$ select save_ranking('loved', 1, city_id => 900000006) $$, 'P0002', 'not found', 'a city you have not been to cannot be ranked');
select throws_ok($$ select save_ranking('loved', 1, country_code => 'FR') $$, 'P0002', 'not found', 'nor a country');
select throws_ok($$ select save_ranking('loved', 1, past_trip_id => '00000000-0000-4000-8000-0000000008d2') $$, 'P0002', 'not found', 'nor someone else''s trip');
select throws_ok($$ select save_ranking('loved', 1) $$, '22023', null, 'nor nothing');
select throws_ok($$ select save_ranking('loved', 1, city_id => 900000001, country_code => 'PT') $$, '22023', null, 'nor two things at once');
select throws_ok($$ select save_ranking('loved', 0, city_id => 900000001) $$, '22023', null, 'nor before the first place');
select throws_ok($$ select save_ranking('loved', 1, city_id => 900000001, answers => '[{"ranking_id": "00000000-0000-4000-8000-0000000008d2", "answer": "new-one"}]') $$,
  '22023', 'not an answer', 'an answer must be about your own list');
select throws_ok('update rankings set score = 10', '42501', null, 'and a score can never be typed');
select lives_ok($$ select save_ranking('loved', 1, country_code => 'PT') $$, 'countries have their own list');
select lives_ok($$ select save_ranking('loved', 1, past_trip_id => '00000000-0000-4000-8000-0000000008d1') $$, 'and so do trips');
select throws_ok(format($$ select save_ranking('loved', 1, country_code => 'JP', answers => '[{"ranking_id": "%s", "answer": "new-one"}]') $$, pg_temp.id_of(1)),
  '22023', 'not an answer', 'a country is never compared with a city');

-- ---------- Dragging ----------

select move_ranking(pg_temp.id_of(3), 1);
select is(pg_temp.ranked(), '3:9.5 1:8.4 2:7.3 4:5.0', 'dragged to the top, it is Loved now');
select move_ranking(pg_temp.id_of(3), 99);
select is(pg_temp.ranked(), '1:9.2 2:7.5 4:5.8 3:4.2', 'dragged past the end, it joins the last row');
select move_ranking(pg_temp.id_of(4), 4);
select is(pg_temp.ranked(), '1:9.2 2:7.5 3:5.8 4:4.2', 'and it can change places with its neighbor');
select throws_ok('select move_ranking(gen_random_uuid(), 1)', '42501', 'not found', 'a row that is not there cannot move');
create temp table mine as select id from rankings where city_id = 900000001;
select pg_temp.sign_in(2);
select set_config('role', 'postgres', true);
grant select on mine to authenticated;
select pg_temp.sign_in(2);
select throws_ok('select move_ranking((select id from mine), 1)', '42501', 'not found', 'and nobody can move someone else''s');

-- ---------- Taking away ----------

select pg_temp.sign_in(1);
delete from rankings where city_id = 900000002;
select is(pg_temp.ranked(), '1:8.4 3:5.8 4:4.2', 'removing one closes the gap');
select save_ranking('fine', 1, city_id => 900000005);
select save_ranking('fine', 1, country_code => 'JP');
select results_eq('select city_id, position from shared_rankings where kind = ''city'' and user_id = auth.uid() order by 2',
  'values (900000001, 1), (900000003, 2), (900000004, 3)', 'a place someone may still be in is not shared, and leaves no gap');
select is((select count(*)::int from shared_rankings where country_code = 'JP'), 0, 'nor is its country');
select replace_past_trip('00000000-0000-4000-8000-0000000008d1',
  '{"name": "Mine", "stops": [{"city_id": 900000001, "days": 2}, {"city_id": 900000003, "days": 2}, {"city_id": 900000005, "days": 2}]}');
set constraints all immediate;
select is(pg_temp.ranked(), '1:8.4 5:5.8 3:4.2', 'correcting a trip keeps the rankings of the cities still in it, and drops the rest');
set constraints all deferred;
delete from visits where city_id = 900000005;
set constraints all immediate;
select is((select count(*)::int from rankings where kind = 'country'), 1, 'a country goes when its last city does');

-- ---------- Boards ----------

select is(pg_temp.board('cities', 'friends'), '1 rank_1 2*, 2 rank_2 1, 3 rank_6 0', 'friends who let you see them, and you');
select is(pg_temp.board('countries', 'friends'), '1 rank_1 1*, 1 rank_2 1, 3 rank_6 0', 'the same number shares a place');
select is(pg_temp.board('days-away', 'friends'), '1 rank_2 30, 2 rank_1 4*, 3 rank_6 0', 'by days away');
insert into board_hides (user_id, hidden_id) values (pg_temp.person(1), pg_temp.person(2));
select is(pg_temp.board('cities', 'friends'), '1 rank_1 2*, 2 rank_6 0', 'a friend you hid is gone from yours');
select is(pg_temp.board('cities', 'everyone'), '1 rank_4 1, 1 rank_5 1', 'Everyone has only those who chose it, counting since they joined');
select is(pg_temp.board('flights', 'everyone'), '1 rank_4 1, 2 rank_5 0', 'and flights');
select throws_ok($$ select * from get_board('miles', 'friends') $$, '22023', null, 'miles are never a board');
select pg_temp.sign_in(5);
select is(pg_temp.board('cities', 'everyone'), '1 rank_5 2*, 2 rank_4 1', 'your own count has everything');
select is((select count(*)::int from get_board('cities', 'everyone', 50)), 1, 'your row is always there, however far down you look');
select pg_temp.be_server();
insert into blocks (blocker_id, blocked_id) values (pg_temp.person(4), pg_temp.person(5));
select pg_temp.sign_in(5);
select is(pg_temp.board('cities', 'everyone'), '1 rank_5 2*', 'nobody sees someone who blocked them');
select pg_temp.sign_in(6);
select throws_ok($$ select * from get_board('cities', 'everyone') $$, '42501', 'not allowed under 18', 'under 18, Everyone is locked');
select is(pg_temp.board('cities', 'friends'), '1 rank_1 2, 2 rank_6 0*', 'but friends are not');

-- ---------- Deleting an account ----------

select pg_temp.be_server();
select lives_ok($$ delete from auth.users where id = pg_temp.person(1) $$, 'an account with rankings can be deleted');
select set_config('role', 'anon', true);
select throws_ok($$ select * from get_board('cities', 'friends') $$, '42501', 'permission denied for function get_board', 'signed out: no boards');

select * from finish();
rollback;
