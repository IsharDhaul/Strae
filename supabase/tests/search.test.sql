-- Search (B11): places, people and clips by name, typos, and who may be found.

begin;
set local client_min_messages = warning;
create extension if not exists pgtap with schema extensions;
select plan(31);

-- Sets the sample data aside. The rollback at the end puts it back.
delete from auth.users;
truncate users, cities, places, clips, search_misses cascade;

create function pg_temp.person(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000006' || lpad(n::text, 2, '0'))::uuid;
$$;
create function pg_temp.sign_in(n int) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', pg_temp.person(n), 'role', 'authenticated')::text, true);
$$;
create function pg_temp.be_server() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.found(query text) returns text[] language sql as $$
  select coalesce(array_agg(coalesce(p.name, c.name || ', ' || c.country_code) order by s.n), '{}')
  from search_places(query) with ordinality as s (city_id, place_id, n)
  join cities c on c.id = s.city_id left join places p on p.id = s.place_id;
$$;

-- Person 1 is searching. 2 is a friend, 3 a stranger, 4 has blocked 1, and 5 is 17.
insert into auth.users (id, email) select pg_temp.person(n), 'search' || n || '@example.com' from generate_series(1, 5) as n;
insert into users (id, name, username, birth_date, sign_up_method) values
  (pg_temp.person(1), 'Searcher', 'searcher', '1999-01-01', 'email'),
  (pg_temp.person(2), 'Zoë Friend', 'zoe_f', '1999-01-01', 'email'),
  (pg_temp.person(3), 'Zoe Stranger', 'zoe_stranger', '1999-01-01', 'email'),
  (pg_temp.person(4), 'Zoe Blocker', 'zoe_blocker', '1999-01-01', 'email'),
  (pg_temp.person(5), 'Teen', 'teen', current_date - interval '17 years', 'email');
insert into friendships (requester_id, addressee_id, status) values (pg_temp.person(1), pg_temp.person(2), 'accepted');
insert into blocks (blocker_id, blocked_id) values (pg_temp.person(4), pg_temp.person(1));

insert into cities (id, name, country_code, country, latitude, longitude) values
  (900000001, 'Lisbon', 'US', 'United States', 44, -70),
  (900000002, 'Lisbon', 'PT', 'Portugal', 38.7, -9.1),
  (900000003, 'New Lisbon', 'US', 'United States', 43, -90),
  (900000004, 'São Paulo', 'BR', 'Brazil', -23.5, -46.6);
insert into places (id, name, kind, city_id, latitude, longitude, is_closed) values
  ('00000000-0000-4000-8000-0000000006b1', 'Lisbon Oceanarium', 'sight', 900000002, 38.7, -9.1, false),
  ('00000000-0000-4000-8000-0000000006b2', 'Castelo de São Jorge', 'sight', 900000002, 38.7, -9.1, false),
  ('00000000-0000-4000-8000-0000000006b3', 'Lisbon Bar', 'nightlife', 900000002, 38.7, -9.1, false),
  ('00000000-0000-4000-8000-0000000006b4', 'Lisbon Gone', 'sight', 900000002, 38.7, -9.1, true),
  ('00000000-0000-4000-8000-0000000006b5', '100% Vegan_', 'food', 900000002, 38.7, -9.1, false);
insert into clips (id, source, uploader_id, status, caption, city_id, duration_seconds, video_playback_id, shows_nightlife, confirmed_ownership_at, reviewed_at, like_count) values
  ('00000000-0000-4000-8000-0000000006c1', 'user-upload', pg_temp.person(2), 'in-review', 'Tiles', 900000002, 10, 'v1', false, now(), now(), 1),
  ('00000000-0000-4000-8000-0000000006c2', 'user-upload', pg_temp.person(2), 'in-review', 'Lisbon at night', 900000004, 10, 'v2', true, now(), now(), 5),
  ('00000000-0000-4000-8000-0000000006c3', 'user-upload', pg_temp.person(2), 'in-review', 'Lisbon, not checked yet', 900000002, 10, 'v3', false, now(), null, 9);
insert into licenses (kind, clip_id, user_id, terms_version, proof_method)
  select 'upload', id, uploader_id, 'x', 'x' from clips;
update clips set status = 'live' where reviewed_at is not null;
insert into clip_places (clip_id, place_id, at_second) values
  ('00000000-0000-4000-8000-0000000006c1', '00000000-0000-4000-8000-0000000006b2', 0);

-- ---------- Places ----------

select pg_temp.sign_in(1);
select is(pg_temp.found('lisbon'), array['Lisbon, PT', 'Lisbon, US', 'Lisbon Bar', 'Lisbon Oceanarium', 'New Lisbon, US'],
  'exact names first, then the town we have places in, then names that start with it');
select is(pg_temp.found('SAO JORGE'), array['Castelo de São Jorge'], 'accents and capitals do not matter');
select is(pg_temp.found('são p'), array['São Paulo, BR'], 'either way round');
select is(pg_temp.found('li'), array['Lisbon, PT', 'Lisbon, US', 'Lisbon Bar', 'Lisbon Oceanarium'], 'two letters match the start of a name');
select is(pg_temp.found('l'), '{}', 'one letter finds nothing');
select is(pg_temp.found('  '), '{}', 'nor do spaces');
select is(pg_temp.found(null), '{}', 'nor nothing');
select is(pg_temp.found('100%'), array['100% Vegan_'], 'signs are only signs');
select is(pg_temp.found('%%%'), '{}', 'and cannot be used to list everything');
select is(pg_temp.found('___'), '{}', 'in any way');
select pg_temp.sign_in(5);
select is(pg_temp.found('lisbon bar'), '{}', 'under 18 never finds nightlife');

-- ---------- People ----------

select pg_temp.sign_in(1);
select results_eq($$ select username from search_people('zoe') $$, array['zoe_f'], 'part of a name finds a friend, not a stranger');
select results_eq($$ select username from search_people('Zoe_Stranger') $$, array['zoe_stranger'], 'a stranger is found by their whole username');
select results_eq($$ select username from search_people('@zoe_stranger') $$, array['zoe_stranger'], 'with or without the @');
select is_empty($$ select * from search_people('Zoe Stranger') $$, 'but not by their name');
select is_empty($$ select * from search_people('zoe_blocker') $$, 'and never someone who blocked you');
select is_empty($$ select * from search_people('searcher') $$, 'or yourself');
select pg_temp.be_server();
delete from friendships;
insert into blocks (blocker_id, blocked_id) values (pg_temp.person(1), pg_temp.person(3));
select pg_temp.sign_in(1);
select is_empty($$ select * from search_people('zoe_stranger') $$, 'or someone you blocked');

-- ---------- Clips ----------

select results_eq($$ select search_clips('lisbon') $$,
  array['00000000-0000-4000-8000-0000000006c2', '00000000-0000-4000-8000-0000000006c1']::uuid[], 'live clips by caption or city, most liked first');
select results_eq($$ select search_clips('sao jorge') $$, array['00000000-0000-4000-8000-0000000006c1']::uuid[], 'or by a place in them');
select is_empty($$ select search_clips('l') $$, 'not by one letter');
select pg_temp.sign_in(5);
select results_eq($$ select search_clips('lisbon') $$, array['00000000-0000-4000-8000-0000000006c1']::uuid[], 'under 18 finds no nightlife clips');

-- ---------- A search that found nothing ----------

select pg_temp.sign_in(1);
select is(search_missed('Lisbom'), 'Lisbon', '"Lisbom" offers Lisbon');
select is(search_missed('qwxzv'), null, 'nonsense offers nothing');
select is(search_missed('QWXZV '), null, 'twice');
select is(search_missed('someone@example.com'), null, 'an email offers nothing');
select is(search_missed('+1 202 555 0104'), null, 'nor does a phone number');
select throws_ok('select * from search_misses', '42501', null, 'nobody can read what others searched');
select pg_temp.be_server();
select results_eq('select query, times from search_misses', $$ values ('qwxzv', 2) $$, 'only real misses are counted, and never emails or phone numbers');

select set_config('role', 'anon', true);
select throws_ok($$ select * from search_places('lisbon') $$, '42501', 'permission denied for function search_places', 'signed out: no search');
select throws_ok($$ select * from search_people('zoe_f') $$, '42501', 'permission denied for function search_people', 'of any kind');

select * from finish();
rollback;
