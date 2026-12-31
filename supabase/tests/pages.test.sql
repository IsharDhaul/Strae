-- Search inside one city, place pages, and other people's pages (B4, B11).

begin;
set local client_min_messages = warning;
create extension if not exists pgtap with schema extensions;
select plan(29);

-- Sets the sample data aside. The rollback at the end puts it back.
truncate users, cities, places, clips cascade;
delete from auth.users;

create function pg_temp.person(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000016' || lpad(n::text, 2, '0'))::uuid;
$$;
create function pg_temp.place(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-00000000160' || lpad(n::text, 1, '0'))::uuid;
$$;
create function pg_temp.sign_in(n int) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', pg_temp.person(n), 'role', 'authenticated')::text, true);
$$;
create function pg_temp.be_server() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;

-- 1 looks. 2 and 3 are friends with 1 and with 4, who has asked 1 and 6. 5 is a signed creator. 6 is 16 and
-- a friend of 1. 7 is a stranger.
insert into auth.users (id, email) select pg_temp.person(n), 'pages' || n || '@example.com' from generate_series(1, 7) as n;
insert into users (id, name, username, birth_date, sign_up_method, created_at)
  select pg_temp.person(n), 'P' || n, 'page_' || n, case n when 6 then (current_date - interval '16 years 2 months')::date else '1999-01-01' end,
         'email', '2026-03-15'
  from generate_series(1, 7) as n;
insert into friendships (requester_id, addressee_id, status, accepted_at) values
  (pg_temp.person(1), pg_temp.person(2), 'accepted', now()), (pg_temp.person(3), pg_temp.person(1), 'accepted', now()),
  (pg_temp.person(4), pg_temp.person(2), 'accepted', now() - interval '2 days'),
  (pg_temp.person(3), pg_temp.person(4), 'accepted', now() - interval '1 day'),
  (pg_temp.person(4), pg_temp.person(7), 'accepted', now()), (pg_temp.person(4), pg_temp.person(1), 'requested', null),
  (pg_temp.person(1), pg_temp.person(6), 'accepted', now()), (pg_temp.person(4), pg_temp.person(6), 'requested', null);
insert into cities (id, name, country_code, country, latitude, longitude) values
  (900000001, 'Riverton', 'PT', 'x', 1, 1), (900000002, 'Riverside', 'PT', 'x', 1, 2), (900000003, 'Farport', 'JP', 'x', 1, 3);
insert into places (id, city_id, name, kind, latitude, longitude) values
  (pg_temp.place(1), 900000001, 'River Cafe', 'cafe', 1, 1), (pg_temp.place(2), 900000002, 'River Museum', 'culture', 1, 2),
  (pg_temp.place(3), 900000001, 'River Bar', 'nightlife', 1, 1);
insert into creators (user_id, bio, city_id) values (pg_temp.person(5), 'Hello', 900000003);
insert into clips (id, source, uploader_id, caption, city_id, duration_seconds, video_playback_id, shows_nightlife, reviewed_at, published_at)
  select pg_temp.place(n), (case when n = 4 then 'strae-short' else 'creator-upload' end)::clip_source,
         case when n <> 4 then pg_temp.person(5) end, 'River clip ' || n, case n when 2 then 900000002 else 900000001 end, 9,
         'pages-' || n, n = 3, now(), '2026-05-20'
  from generate_series(1, 4) as n;
insert into licenses (clip_id, kind, user_id, terms_version, proof_method)
  select id, (case when source = 'strae-short' then 'stock' else 'creator' end)::license_kind, uploader_id, 'v1', 'x' from clips;
update clips set status = 'live';
insert into clip_places (clip_id, place_id) select pg_temp.place(n), pg_temp.place(n) from generate_series(1, 3) as n;
insert into strae_shorts (clip_id, shot_list, facts, footage, voice_id, music_credit) values
  (pg_temp.place(4), '["secret shot"]', '["secret fact"]', '[{"id": "9", "author": "A Filmer", "url": "https://example.com/9", "note": "secret note", "checkByEye": true}]', 'voice', 'A Song');
insert into follows (user_id, creator_id) values (pg_temp.person(1), pg_temp.person(5)), (pg_temp.person(7), pg_temp.person(5));

-- ---------- Search inside one city ----------

select pg_temp.sign_in(1);
select is((select count(*)::int from search_places('river')), 5, 'everywhere: two towns and three places');
select results_eq($$ select place_id from search_places('river', 900000002) $$, $$ values (pg_temp.place(2)) $$, 'in one city: its places only');
select results_eq($$ select * from search_clips('river', 900000002) $$, $$ values (pg_temp.place(2)) $$, 'and its clips only');
select is((select count(*)::int from search_clips('river')), 4, 'clips everywhere');

-- ---------- Want to go ----------

select pg_temp.be_server();
insert into want_to (user_id, city_id, reason) select pg_temp.person(n), 900000001, 'search' from generate_series(2, 4) as n;
insert into want_to (user_id, place_id, reason) select pg_temp.person(n), pg_temp.place(3), 'search' from generate_series(2, 4) as n;
insert into want_to (user_id, place_id, reason) values (pg_temp.person(5), pg_temp.place(2), 'search'), (pg_temp.person(7), pg_temp.place(2), 'search');
insert into want_to (user_id, city_id, reason, created_at) select pg_temp.person(n), 900000003, 'search', now() - interval '8 days' from generate_series(2, 5) as n;
select pg_temp.sign_in(1);
select is(get_saved_count(city_id => 900000001), 3, 'how many saved a city');
select is(get_saved_count(place_id => pg_temp.place(2)), 2, 'a place');
select is(get_saved_count(country_code => 'PT'), 5, 'and anything in a country, each person once');
select is(get_saved_count(), 0, 'nothing asked, nothing told');
select results_eq('select city_id, place_id, people from get_saved_this_week()',
  $$ values (900000001, null::uuid, 3), (null::integer, pg_temp.place(3), 3) $$, 'this week only, and never for fewer than three people');
select pg_temp.sign_in(6);
select results_eq('select city_id, people from get_saved_this_week()', $$ values (900000001, 3) $$, 'under 18: no nightlife');

-- ---------- People ----------

select pg_temp.sign_in(1);
select results_eq('select username, knows from get_friend_requests()',
  $$ values ('page_4', array[pg_temp.person(2), pg_temp.person(3)]) $$, 'who asked, and the friends you share, but nobody else they know');
select pg_temp.be_server();
update users set visibility = 'friends' where id = pg_temp.person(2);
insert into visits (user_id, city_id, source, is_over) values (pg_temp.person(2), 900000001, 'by-hand', true), (pg_temp.person(2), 900000003, 'by-hand', true),
  (pg_temp.person(2), 900000002, 'strae', false), (pg_temp.person(3), 900000001, 'by-hand', true);
select pg_temp.sign_in(1);
select results_eq('select username, cities, countries from get_friends()',
  $$ values ('page_2', 2, 2), ('page_3', null, null), ('page_6', null, null) $$, 'friends, with counts only where they share them and never somewhere they may still be');
select pg_temp.sign_in(7);
select is((select string_agg(username, ' ') from get_friends()), 'page_4', 'and only your own friends');
select pg_temp.sign_in(4);
select is((select count(*)::int from get_friend_requests()), 0, 'the one who asked sees no request');
select results_eq($$ select username, joined_in from get_person(pg_temp.person(7)) $$, $$ values ('page_7', '2026-03') $$, 'a page has the month someone joined');
select pg_temp.sign_in(1);
select results_eq($$ select has_creator_badge, bio, city_id, posting_since, clip_count, place_count, follower_count, is_followed from get_creator(pg_temp.person(5)) $$,
  $$ values (true, 'Hello', 900000003, '2026-05', 3, 3, 2, true) $$, 'a creator in numbers');
select results_eq($$ select has_creator_badge, bio, city_id, posting_since, clip_count, is_followed from get_creator(pg_temp.person(7)) $$,
  $$ values (false, null::text, null::integer, '2026-03', 0, false) $$, 'anyone else has no badge, bio or city');
select results_eq($$ select username, clip_count, city_id from search_people('page_5') $$, $$ values ('page_5', 3, 900000003) $$, 'search shows how many clips a creator has, and their city');
select results_eq($$ select username, clip_count, city_id from search_people('page_7') $$, $$ values ('page_7', 0, null::integer) $$, 'and no city for anyone else');
select is((select count(*)::int from search_people('page')), 5, 'part of a name still finds only people you have a link to');
select pg_temp.sign_in(6);
select results_eq($$ select clip_count, place_count from get_creator(pg_temp.person(5)) $$, $$ values (2, 2) $$, 'under 18: nightlife is not counted');
select is((select clip_count from search_people('page_5')), 2, 'nor in search');
select pg_temp.be_server();
insert into blocks (blocker_id, blocked_id) values (pg_temp.person(5), pg_temp.person(1));
select pg_temp.sign_in(1);
select is((select count(*)::int from get_creator(pg_temp.person(5))) + (select count(*)::int from get_person(pg_temp.person(5))), 0, 'nobody opens the page of someone who blocked them');

-- ---------- Credits ----------

select results_eq($$ select footage::text, music, has_ai_voice from get_short_credits(array[pg_temp.place(4), pg_temp.place(1)]) $$,
  $$ values ('[{"url": "https://example.com/9", "author": "A Filmer"}]', 'A Song', true) $$, 'credits, and nothing else about how it was made');
select throws_ok('select shot_list from strae_shorts', '42501', null, 'the rest stays on the server');
select pg_temp.be_server();
update clips set status = 'removed' where id = pg_temp.place(4);
select pg_temp.sign_in(1);
select is((select count(*)::int from get_short_credits(array[pg_temp.place(4)])), 0, 'none once it is taken down');

-- ---------- Signed out ----------

select set_config('role', 'anon', true);
select throws_ok($$ select get_saved_count(city_id => 1) $$, '42501', null, 'signed out: no numbers');
select throws_ok($$ select * from get_person(pg_temp.person(1)) $$, '42501', null, 'no pages');
select throws_ok($$ select * from search_places('river') $$, '42501', null, 'and no search');

select * from finish();
rollback;
