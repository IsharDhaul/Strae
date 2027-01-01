-- Reviewing clips (C4 part 2). What review-clip makes of the answers is tested in pipeline/video/.
-- Two people pressing at the same moment needs two connections, so here the second one comes just after.

begin;
set local client_min_messages = warning;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

-- Sets the sample data aside. The rollback at the end puts it back.
truncate users, cities, places, clips, licenses, config, files_to_delete cascade;
delete from auth.users;

create function pg_temp.person(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000021' || lpad(n::text, 2, '0'))::uuid;
$$;
create function pg_temp.clip(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000022' || lpad(n::text, 2, '0'))::uuid;
$$;
create function pg_temp.place(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000023' || lpad(n::text, 2, '0'))::uuid;
$$;
create function pg_temp.sign_in(n int) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', pg_temp.person(n), 'role', 'authenticated')::text, true);
$$;
-- Everything a decision may change, to see that a refused one changed nothing.
create function pg_temp.state(n int) returns text language sql security definer as $$
  select concat_ws('|', c.status, c.status_reason, c.caption, c.shows_nightlife, c.reviewed_at is not null, c.reviewed_by,
    (select string_agg(right(cp.place_id::text, 1), ',' order by cp.place_id) from public.clip_places as cp where cp.clip_id = c.id))
  from public.clips as c where c.id = pg_temp.clip(n);
$$;
-- In review, with places 1 (a sight) and 2 (nightlife, closed). Person 3 is the uploader, and null makes a short.
create function pg_temp.add_clip(n int, uploader int, version text default '1') returns void language sql as $$
  insert into public.clips (id, source, uploader_id, status, caption, city_id, duration_seconds, video_upload_id, video_asset_id,
      video_playback_id, confirmed_ownership_at, created_at)
    values (pg_temp.clip(n), case when uploader is null then 'strae-short' else 'user-upload' end::clip_source, pg_temp.person(uploader),
      'in-review', case when uploader is null then '' else 'Mine' end, 900000001, 20, 'upload-' || n, 'asset-' || n, 'play-' || n,
      case when uploader is not null then now() end, now() - interval '1 day' + n * interval '1 minute');
  insert into public.clip_places (clip_id, place_id, at_second, is_confirmed)
    values (pg_temp.clip(n), pg_temp.place(1), 5, true), (pg_temp.clip(n), pg_temp.place(2), 2, true);
  insert into public.licenses (kind, clip_id, user_id, terms_version, proof_method)
    select case when uploader is null then 'stock' else 'upload' end::license_kind, pg_temp.clip(n), pg_temp.person(uploader), version, 'Accepted'
    where version is not null;
$$;

insert into auth.users (id, email) select pg_temp.person(n), 'review-' || n || '@example.com' from generate_series(1, 5) as n;
insert into users (id, username, name, birth_date, sign_up_method)
  select pg_temp.person(n), 'review_' || n, 'Person', case n when 5 then current_date - interval '17 years' else '1998-01-01' end, 'email'
  from generate_series(1, 5) as n;
insert into cities (id, name, country_code, country, latitude, longitude) values
  (900000001, 'Testville', 'US', 'United States', 44, -70);
insert into places (id, name, kind, city_id, latitude, longitude, is_closed)
  select pg_temp.place(n), 'Place ' || n, case n when 2 then 'nightlife' else 'sight' end::place_kind, 900000001, 44, -70, n = 2
  from generate_series(1, 3) as n;

-- Who may review. 1 and 2 are reviewers, 3 uploads, 4 is a stranger, and 5 is on the list but 17.

select pg_temp.add_clip(1, null);
select is(is_reviewer(pg_temp.person(1)), false, 'with no list, nobody is a reviewer');
select throws_ok('select get_review_queue(pg_temp.person(1))', '42501', 'not allowed', 'and nobody sees the queue');
insert into config (key, value) select 'reviewer_ids', jsonb_agg(pg_temp.person(n)) from unnest(array[1, 2, 5, 6]) as n;
select results_eq('select n, is_reviewer(pg_temp.person(n)) from generate_series(1, 6) as n',
  'values (1, true), (2, true), (3, false), (4, false), (5, false), (6, false)', 'only adults on the list with an account are reviewers');
select is(is_reviewer(null), false, 'nobody signed in is not one');

create function pg_temp.requests(person int) returns table (request text) language sql as $$
  select format(r, person) from unnest(array[
    'select get_review_queue(pg_temp.person(%s))',
    'select approve_clip(pg_temp.person(%s), pg_temp.clip(1), true, ''x'')',
    'select reject_clip(pg_temp.person(%s), pg_temp.clip(1), ''x'')',
    'select take_down_clip(pg_temp.person(%s), pg_temp.clip(1), ''x'')',
    'select approve_clip(pg_temp.person(%s), pg_temp.clip(99), null, null)',
    'select reject_clip(pg_temp.person(%s), pg_temp.clip(99), '''')']) as r;
$$;
create temp table before as select pg_temp.state(1) as state;
select throws_ok(request, '42501', 'not allowed', 'a stranger is refused: ' || request) from pg_temp.requests(4);
select throws_ok(request, '42501', 'not allowed', 'someone under 18 is refused: ' || request) from pg_temp.requests(5);
create temp table app_requests as select request from pg_temp.requests(1) union all select 'select is_reviewer(pg_temp.person(1))';
grant select on app_requests to authenticated;
select pg_temp.sign_in(1);
select throws_ok(request, '42501', 'permission denied for function ' || substring(request from 'select (\w+)'),
  'the app can''t call it, even for a reviewer: ' || request) from app_requests;
reset role;
select is(pg_temp.state(1), state, 'and nothing changed') from before;

-- What the app can read

update clips set reviewed_by = pg_temp.person(1), uploader_id = pg_temp.person(3), source = 'user-upload' where id = pg_temp.clip(1);
select pg_temp.sign_in(3);
select throws_ok('select reviewed_by from clips', '42501', null, 'nobody in the app can see who reviewed a clip');
select is((select count(*) from (select id, status, status_reason, caption, video_playback_id, reviewed_at, deleted_at from clips) as c), 1::bigint,
  'but the other columns can still be read');
reset role;
select results_eq($$ select column_name::text collate "default" from information_schema.columns as c where table_schema = 'public' and table_name = 'clips'
    and not has_column_privilege('authenticated', 'public.clips', c.column_name, 'select') $$,
  $$ values ('reviewed_by') $$, 'a new column on clips has to be granted to the app, or left out here on purpose');
delete from clips;

-- The queue

select is(get_review_queue(pg_temp.person(1)), '{"count": 0, "clips": []}', 'an empty queue');
select pg_temp.add_clip(2, 3);
select pg_temp.add_clip(1, null, 'pixabay');
select pg_temp.add_clip(3, 3, null);
select pg_temp.add_clip(4, 3);
update clips set status = 'rejected' where id = pg_temp.clip(4);
insert into clip_signals (clip_id, tags) values (pg_temp.clip(1), '{}'), (pg_temp.clip(2), '{"mood": "calm"}');
insert into strae_shorts (clip_id, shot_list, footage, music_credit, shown_words) values (pg_temp.clip(1),
  '{"segments": [{"screenText": "First"}, {"screenText": null}]}',
  '[{"id": "1", "author": "A", "url": "https://example.com/1", "license": "x", "checkByEye": false}, {"id": "2", "author": "B", "url": "https://example.com/2", "license": "x"}]',
  'A song', '{Testville,First,Last}');
create temp table queue as select get_review_queue(pg_temp.person(1)) as q;
select is(q -> 'count', '3', 'counts what is in review') from queue;
select is(jsonb_path_query_array(q, '$.clips[*].id'), jsonb_build_array(pg_temp.clip(1), pg_temp.clip(2), pg_temp.clip(3)), 'oldest first') from queue;
select is((q #> '{clips,0}') - 'addedAt', jsonb_build_object('id', pg_temp.clip(1), 'source', 'strae-short', 'caption', '', 'seconds', 20,
    'city', '{"name": "Testville", "country": "United States"}'::jsonb,
    'places', jsonb_build_array(
      jsonb_build_object('id', pg_temp.place(2), 'name', 'Place 2', 'kind', 'nightlife', 'isClosed', true, 'atSecond', 2),
      jsonb_build_object('id', pg_temp.place(1), 'name', 'Place 1', 'kind', 'sight', 'isClosed', false, 'atSecond', 5)),
    'tags', null, 'licenseVersion', 'pixabay', 'uploader', null, 'playbackId', 'play-1', 'coverSecond', null,
    'short', '{"words": ["Testville", "First", "Last"], "music": "A song", "footage": [
      {"author": "A", "url": "https://example.com/1", "checkByEye": false}, {"author": "B", "url": "https://example.com/2", "checkByEye": true}]}'::jsonb),
  'a short with all it needs. Footage with no mark has to be checked') from queue;
update strae_shorts set shown_words = null;
select is(get_review_queue(pg_temp.person(1)) #> '{clips,0,short,words}', 'null', 'words that were not saved show as none, never as the script''s');
update strae_shorts set shown_words = '{}';
select is(get_review_queue(pg_temp.person(1)) #> '{clips,0,short,words}', '[]', 'which is not the same as a video without words');
select results_eq($$ select q #>> '{clips,1,uploader}', q #> '{clips,1,tags}', q #>> '{clips,1,licenseVersion}', q #> '{clips,1,short}' from queue $$,
  $$ values ('review_3', '{"mood": "calm"}'::jsonb, '1', 'null'::jsonb) $$, 'an upload has its uploader''s username');
select is(q #> '{clips,2,licenseVersion}', 'null', 'no license shows as none') from queue;
select ok(q::text !~ '@|1998|birth|email|phone', 'never an email, phone number or birth date') from queue;
select is(jsonb_path_query_array(get_review_queue(pg_temp.person(1), 2), '$.clips[*].id'), jsonb_build_array(pg_temp.clip(3)), 'can skip the first ones');
select pg_temp.add_clip(n, null) from generate_series(10, 30) as n;
select is(jsonb_array_length(get_review_queue(pg_temp.person(1)) -> 'clips'), 20, 'gives 20 at a time');
delete from clips;

-- Approving a short

select pg_temp.add_clip(1, null, 'sample');
create temp table refused (clip int, request text, code text, why text);
insert into refused values
  (1, 'pg_temp.clip(1), null, ''Hi''', '22023', 'say if it shows nightlife'),
  (1, 'pg_temp.clip(1), true, null', '22023', 'caption needs 1 to 150 characters'),
  (1, 'pg_temp.clip(1), true, E'' \n ''', '22023', 'caption needs 1 to 150 characters'),
  (1, 'pg_temp.clip(1), true, repeat(''x'', 151)', '22023', 'caption needs 1 to 150 characters'),
  (1, 'pg_temp.clip(1), true, ''Hi'', array[pg_temp.place(1), pg_temp.place(3)]', '22023', 'place is not on this clip'),
  (1, 'pg_temp.clip(1), true, ''Hi'', array[null]::uuid[]', '22023', 'place is not on this clip'),
  (1, 'pg_temp.clip(1), false, ''Hi''', '22023', 'names a nightlife place'),
  (1, 'pg_temp.clip(1), false, ''Hi'', array[pg_temp.place(1)]', '22023', 'names a nightlife place');
create temp table fresh as select pg_temp.state(1) as state;
select throws_ok('select approve_clip(pg_temp.person(1), ' || request || ')', code, why, 'refused: ' || request) from refused;
select is(pg_temp.state(1), state, 'a refused approval changes nothing, places included') from fresh;
select lives_ok($$ select approve_clip(pg_temp.person(1), pg_temp.clip(1), false, '  Hello ', array[pg_temp.place(2), pg_temp.place(2)]) $$,
  'a short goes live, whatever its stock license says');
select is(pg_temp.state(1), concat_ws('|', 'live', 'Hello', false, true, pg_temp.person(1), '1'),
  'with its caption, the nightlife answer, who and when, and without the wrong place');
select ok(published_at is not null, 'and when it was published') from clips where id = pg_temp.clip(1);

-- The second press

create temp table decided as select pg_temp.state(1) as state;
select throws_ok('select approve_clip(pg_temp.person(2), pg_temp.clip(1), true, ''Mine'')', '55000', 'not in review', 'it can''t be approved twice');
select throws_ok('select reject_clip(pg_temp.person(2), pg_temp.clip(1), ''No'')', '55000', 'not in review', 'or rejected after that');
select is(pg_temp.state(1), state, 'and the first decision stands') from decided;
select throws_ok('select approve_clip(pg_temp.person(1), pg_temp.clip(99), true, ''Hi'')', 'P0002', 'not found', 'a clip that is gone');

-- 150 characters, counted as people count them

select pg_temp.add_clip(2, null);
select lives_ok($$ select approve_clip(pg_temp.person(1), pg_temp.clip(2), true, repeat('🌍', 150)) $$, 'a caption of 150 is fine');
select is(shows_nightlife, true, 'a clip with a nightlife place can be approved with a yes') from clips where id = pg_temp.clip(2);

-- Approving an upload

select pg_temp.add_clip(n, 3, version) from (values (10, 'sample-1'), (11, 'Sample'), (12, ' SAMPLE-2'), (13, ''), (14, null), (15, '1'), (16, '1')) as v (n, version);
select throws_ok(format('select approve_clip(pg_temp.person(1), pg_temp.clip(%s), true)', n), '55000', 'no real license', 'no real license: clip ' || n)
  from generate_series(10, 14) as n;
update licenses set revoked_at = now() where clip_id = pg_temp.clip(15);
select throws_ok('select approve_clip(pg_temp.person(1), pg_temp.clip(15), true)', '55000', 'no real license', 'or one that has ended');
select throws_ok('select approve_clip(pg_temp.person(1), pg_temp.clip(16), true, ''New'')', '22023', 'an upload can not be changed', 'its caption can''t be changed');
select throws_ok('select approve_clip(pg_temp.person(1), pg_temp.clip(16), true, null, array[pg_temp.place(1)])', '22023', 'an upload can not be changed',
  'nor its places');
select throws_ok('select approve_clip(pg_temp.person(1), pg_temp.clip(16), false)', '22023', 'names a nightlife place', 'nor a nightlife place denied');
select is((select count(*) from clips where uploader_id = pg_temp.person(3) and status = 'in-review'), 7::bigint, 'all of them still wait');
select lives_ok('select approve_clip(pg_temp.person(1), pg_temp.clip(16), true)', 'an upload with a real license goes live');
select is(pg_temp.state(16), concat_ws('|', 'live', 'Mine', true, true, pg_temp.person(1), '1,2'), 'as its uploader made it');
select is((select city_id from clips where id = pg_temp.clip(16)), 900000001, 'in the same city');
insert into licenses (kind, user_id, terms_version, proof_method) values ('creator', pg_temp.person(3), 'creator-1', 'Signed');
select lives_ok('select approve_clip(pg_temp.person(1), pg_temp.clip(14), true)', 'a creator license covers it too');
update clips set video_playback_id = null where id = pg_temp.clip(13);
select throws_ok('select approve_clip(pg_temp.person(1), pg_temp.clip(13), true)', '55000', 'clip is not complete', 'never without a video');

-- Rejecting

select throws_ok(format('select reject_clip(pg_temp.person(1), pg_temp.clip(10), %s)', reason), '22023', 'reason needs 1 to 200 characters', 'a reason can''t be ' || reason)
  from unnest(array['null', '''''', 'E'' \n''', 'repeat(''x'', 201)']) as reason;
select is(status::text, 'in-review', 'and it still waits') from clips where id = pg_temp.clip(10);
select lives_ok($$ select reject_clip(pg_temp.person(2), pg_temp.clip(10), repeat('x', 200)) $$, 'a reason of 200 is fine');
select lives_ok($$ select reject_clip(pg_temp.person(2), pg_temp.clip(11), ' Too dark ') $$, 'a clip is rejected');
select is(pg_temp.state(11), concat_ws('|', 'rejected', 'Too dark', 'Mine', true, pg_temp.person(2), '1,2'), 'with the reason, who and when');
select throws_ok('select approve_clip(pg_temp.person(1), pg_temp.clip(11), true)', '55000', 'not in review', 'and can''t be approved after that');
select throws_ok('select reject_clip(pg_temp.person(1), pg_temp.clip(11), ''Again'')', '55000', 'not in review', 'or rejected twice');
select pg_temp.sign_in(3);
select results_eq('select status_reason from clips where id = pg_temp.clip(11)', $$ values ('Too dark') $$, 'its uploader reads the reason');
reset role;

-- Its uploader deletes it first

select delete_upload(pg_temp.person(3), pg_temp.clip(12));
select throws_ok('select approve_clip(pg_temp.person(1), pg_temp.clip(12), true)', 'P0002', 'not found', 'a deleted clip can''t be approved');
select throws_ok('select reject_clip(pg_temp.person(1), pg_temp.clip(12), ''No'')', 'P0002', 'not found', 'or rejected');

-- Taking down

insert into reports (reporter_id, clip_id, reason) values (pg_temp.person(4), pg_temp.clip(16), 'scam');
select throws_ok('select take_down_clip(pg_temp.person(2), pg_temp.clip(16), '' '')', '22023', 'reason needs 1 to 200 characters', 'taking down needs a reason');
select throws_ok('select take_down_clip(pg_temp.person(2), pg_temp.clip(15), ''No'')', '55000', 'not live', 'a clip in review can''t be taken down');
select is(status::text, 'in-review', 'and stays') from clips where id = pg_temp.clip(15);
select lives_ok('select take_down_clip(pg_temp.person(2), pg_temp.clip(16), ''A scam'')', 'a live clip is taken down');
select is(pg_temp.state(16), concat_ws('|', 'removed', 'A scam', 'Mine', true, true, pg_temp.person(1), '1,2'), 'with the reason, and it still says who approved it');
select is((select count(*) from reports where handled_at is null and outcome is null), 1::bigint, 'its report stays open');
select throws_ok('select take_down_clip(pg_temp.person(1), pg_temp.clip(16), ''Again'')', '55000', 'not live', 'it can''t be taken down twice');
select throws_ok('select approve_clip(pg_temp.person(1), pg_temp.clip(16), true)', '55000', 'not in review', 'or brought back');

select * from finish();
rollback;
