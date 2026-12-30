-- Posting a clip (C3 part 4). What create-upload and video-webhook do with these is tested in pipeline/video/.

begin;
set local client_min_messages = warning;
create extension if not exists pgtap with schema extensions;
select plan(36);

-- Sets the sample data aside. The rollback at the end puts it back.
truncate users, cities, places, clips, licenses, config cascade;
delete from auth.users;

create function pg_temp.person(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000007' || lpad(n::text, 2, '0'))::uuid;
$$;
create function pg_temp.clip(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000008' || lpad(n::text, 2, '0'))::uuid;
$$;
create function pg_temp.place(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000009' || lpad(n::text, 2, '0'))::uuid;
$$;
create function pg_temp.sign_in(n int) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', pg_temp.person(n), 'role', 'authenticated')::text, true);
$$;
-- Posts clip n with details that are fine unless told otherwise.
create function pg_temp.post(n int, caption text default 'A view', city int default 900000001,
  places jsonb default jsonb_build_array(jsonb_build_object('place_id', pg_temp.place(1), 'at_second', 3)),
  cover real default 2, confirms boolean default true) returns void language sql as $$
  select public.post_upload(pg_temp.clip(n), caption, city, places, cover, confirms);
$$;
create function pg_temp.at(place uuid, second real) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('place_id', place, 'at_second', second));
$$;
-- What is saved for clip n: its status, then how many places and licenses it has.
create function pg_temp.saved(n int) returns text language sql security definer as $$
  select format('%s %s %s', c.status, (select count(*) from public.clip_places where clip_id = c.id),
    (select count(*) from public.licenses where clip_id = c.id)) from public.clips as c where c.id = pg_temp.clip(n);
$$;

-- 1 may post, 2 is not on the list, 3 is 17, 4 has not accepted the terms, 5 has taken that back.
insert into auth.users (id, email) select pg_temp.person(n), 'post' || n || '@example.com' from generate_series(1, 5) as n;
insert into users (id, name, username, birth_date, sign_up_method)
  select pg_temp.person(n), 'Person ' || n, 'post_' || n,
    case n when 3 then current_date - interval '17 years' else '1999-01-01' end, 'email' from generate_series(1, 5) as n;
insert into consents (user_id, document, version, accepted_at, withdrawn_at) values
  (pg_temp.person(1), 'upload-terms', 'old', now() - interval '2 days', null),
  (pg_temp.person(1), 'upload-terms', 'new', now() - interval '1 day', null),
  (pg_temp.person(1), 'terms', 'other', now(), null),
  (pg_temp.person(2), 'upload-terms', 'new', now(), null),
  (pg_temp.person(3), 'upload-terms', 'new', now(), null),
  (pg_temp.person(5), 'upload-terms', 'new', now(), now());
insert into cities (id, name, country_code, country, latitude, longitude) values
  (900000001, 'Testville', 'US', 'United States', 44, -70);
insert into places (id, name, kind, city_id, latitude, longitude, sources) values
  (pg_temp.place(1), 'One', 'sight', 900000001, 44, -70, '{test}'), (pg_temp.place(2), 'Two', 'sight', 900000001, 44, -70, '{test}');

-- Who may start an upload

select is(check_uploader(pg_temp.person(1)), 'not allowed', 'nobody may post while there is no list');
insert into config (key, value)
  select 'uploader_ids', jsonb_agg(pg_temp.person(n)) from unnest('{1,3,4,5}'::int[]) as n;
select is(check_uploader(pg_temp.person(1)), null, 'an adult on the list who accepted the terms may');
select is(check_uploader(pg_temp.person(2)), 'not allowed', 'someone who is not on the list may not');
select is(check_uploader(pg_temp.person(3)), 'not allowed', 'nor someone under 18 who is');
select is(check_uploader(pg_temp.person(4)), 'terms not accepted', 'nor someone who has not accepted the upload terms');
select is(check_uploader(pg_temp.person(5)), 'terms not accepted', 'nor someone who took that back');
select throws_ok($$ select start_upload(pg_temp.person(2), 'no', 20) $$, '42501', 'not allowed', 'starting checks it again');

select isnt(start_upload(pg_temp.person(1), 'upload-1', 20), null, 'starting gives the clip its ID');
select results_eq($$ select source::text, uploader_id, status::text, duration_seconds from clips where video_upload_id = 'upload-1' $$,
  $$ values ('user-upload', pg_temp.person(1), 'uploading', 20::real) $$, 'and saves it with its upload ID and claimed length');

-- How many may be unfinished

select start_upload(pg_temp.person(1), 'many-' || n, 20) from generate_series(2, 40) as n;
select throws_ok($$ select start_upload(pg_temp.person(1), 'one-more', 20) $$, '42501', 'too many tries', '40 unfinished is the limit');
update clips set status = 'processing';
select is(check_uploader(pg_temp.person(1)), 'too many tries', 'a video that arrived without its details still counts');
update clips set confirmed_ownership_at = now();
select is(check_uploader(pg_temp.person(1)), null, 'one with its details does not');
update clips set confirmed_ownership_at = null, status = 'uploading', created_at = now() - interval '61 minutes';
select is(check_uploader(pg_temp.person(1)), null, 'nor does one whose link has ended');
insert into config (key, value) values ('unfinished_uploads', '0');
select is(check_uploader(pg_temp.person(1)), 'too many tries', 'the limit can be changed in config');

-- Posting the details. 1 and 2 wait for their video, 3 and 4 have it, 5 was rejected, 6 is a short.

truncate clips cascade;
insert into clips (id, source, uploader_id, status, duration_seconds, video_playback_id)
  select pg_temp.clip(n::int), 'user-upload', pg_temp.person(1), status::clip_status, 20,
    case when status = 'uploading' then null else 'play-' || n end
  from unnest(array['uploading', 'uploading', 'processing', 'processing', 'rejected']) with ordinality as c (status, n);
insert into clips (id, source, status, duration_seconds, video_playback_id)
  values (pg_temp.clip(6), 'strae-short', 'processing', 20, 'play-6');

select pg_temp.sign_in(2);
select throws_ok('select pg_temp.post(1)', 'P0002', 'not found', 'nobody can post someone else''s clip');
select throws_ok('select pg_temp.post(6)', 'P0002', 'not found', 'or a short');
select throws_ok($$ select start_upload(pg_temp.person(1), 'x', 20) $$, '42501', null, 'the app can''t start an upload by itself');
select throws_ok($$ select check_uploader(pg_temp.person(1)) $$, '42501', null, 'or ask whether someone else may post');

select pg_temp.sign_in(1);
select throws_ok($$ select pg_temp.post(1, caption => repeat('a', 151)) $$, '22023', 'caption too long', 'a caption has 150 characters at most');
select throws_ok('select pg_temp.post(1, city => 1)', '22023', 'no such city', 'the city has to exist');
select throws_ok('select pg_temp.post(1, confirms => false)', '22023', 'ownership not confirmed', 'the tick has to be on');
select throws_ok('select pg_temp.post(1, cover => 21)', '22023', 'outside the clip', 'the cover has to be inside the clip');
select throws_ok('select pg_temp.post(1, places => pg_temp.at(pg_temp.place(1), 21))', '22023', 'outside the clip', 'and so do the places');
select throws_ok('select pg_temp.post(1, places => pg_temp.at(pg_temp.place(1), -1))', '22023', 'outside the clip', 'at both ends');
select throws_ok('select pg_temp.post(1, places => pg_temp.at(pg_temp.place(9), 1))', '23503', null, 'a place has to exist');
select is(pg_temp.saved(1), 'uploading 0 0', 'nothing is saved when anything is refused');

select pg_temp.post(1, caption => repeat('é', 150),
  places => pg_temp.at(pg_temp.place(1), 5) || pg_temp.at(pg_temp.place(1), 4) || pg_temp.at(pg_temp.place(2), 20), cover => 20);
select is(pg_temp.saved(1), 'uploading 2 1', 'details that come first wait for the video');
select results_eq($$ select at_second, is_confirmed from clip_places where clip_id = pg_temp.clip(1) order by 1 $$,
  $$ values (4::real, true), (20::real, true) $$, 'a place picked twice is saved once, from its first second');
select is((select cover_second from clips where id = pg_temp.clip(1)), 19.9::real, 'the cover is never the very end, which has no picture');
select pg_temp.post(1, caption => 'Another');
select is((select char_length(caption) from clips where id = pg_temp.clip(1)), 150, 'posting twice changes nothing');
select is(pg_temp.saved(1), 'uploading 2 1', 'and adds nothing');

select pg_temp.post(3, places => '[]', cover => null);
select is(pg_temp.saved(3), 'in-review 0 1', 'details that come after the video send the clip to review');
select is((select cover_second from clips where id = pg_temp.clip(3)), null, 'with no cover picked, none is saved, which means the first frame');
select pg_temp.post(5);
select is(pg_temp.saved(5), 'rejected 0 0', 'a rejected clip stays rejected');

reset role;
select is((select terms_version from licenses where clip_id = pg_temp.clip(3)), 'new', 'the license has the version they accepted last');
update consents set withdrawn_at = now() where document = 'upload-terms';
select pg_temp.sign_in(1);
select throws_ok('select pg_temp.post(4)', '42501', 'terms not accepted', 'without the terms there is no license, so nothing is posted');

select * from finish();
rollback;
