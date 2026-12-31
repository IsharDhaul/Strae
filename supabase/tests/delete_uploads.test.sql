-- Deleting clips (C3 part 5). What delete-upload and the clean-up command do at Mux is tested in pipeline/video/.

begin;
set local client_min_messages = warning;
create extension if not exists pgtap with schema extensions;
select plan(37);

-- Sets the sample data aside. The rollback at the end puts it back.
truncate users, cities, places, clips, licenses, config, files_to_delete cascade;
delete from auth.users;

create function pg_temp.person(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000011' || lpad(n::text, 2, '0'))::uuid;
$$;
create function pg_temp.clip(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000012' || lpad(n::text, 2, '0'))::uuid;
$$;
create function pg_temp.sign_in(n int) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', pg_temp.person(n), 'role', 'authenticated')::text, true);
$$;
create function pg_temp.status(n int) returns text language sql security definer as $$
  select status::text from public.clips where id = pg_temp.clip(n);
$$;
create function pg_temp.listed(n int) returns bigint language sql security definer as $$
  select count(*) from public.files_to_delete where video_upload_id = 'upload-' || n and video_asset_id is not distinct from
    case when n = 1 then null else 'asset-' || n end;
$$;
-- A clip with a license. A live one has everything a live clip needs.
create function pg_temp.add_clip(n int, person int, status clip_status) returns void language sql as $$
  insert into public.clips (id, source, uploader_id, status, city_id, duration_seconds, video_upload_id, video_asset_id,
      video_playback_id, shows_nightlife, confirmed_ownership_at, reviewed_at)
    values (pg_temp.clip(n), 'user-upload', pg_temp.person(person), 'processing', 900000001, 20, 'upload-' || n,
      case when n > 1 then 'asset-' || n end, case when n > 1 then 'play-' || n end, false, now(), now());
  insert into public.licenses (kind, clip_id, user_id, terms_version, proof_method)
    values ('upload', pg_temp.clip(n), pg_temp.person(person), '1', 'Accepted');
  update public.clips set status = add_clip.status where id = pg_temp.clip(n);
$$;

insert into auth.users (id, email) select pg_temp.person(n), 'delete-' || n || '@example.com' from generate_series(1, 4) as n;
insert into users (id, username, name, birth_date, sign_up_method) select pg_temp.person(n), 'delete_' || n, 'Person', '1998-01-01', 'email' from generate_series(1, 4) as n;
insert into cities (id, name, country_code, country, latitude, longitude) values
  (900000001, 'Testville', 'US', 'United States', 44, -70);

-- Who may delete, and at which status. Person 1 has one clip of each, and person 2 has three live ones.

select pg_temp.add_clip(n::int, 1, status) from unnest(enum_range(null::clip_status)) with ordinality as s (status, n);
select pg_temp.add_clip(n, 2, 'live') from generate_series(11, 13) as n;

select throws_ok('select delete_upload(pg_temp.person(2), pg_temp.clip(5))', 'P0002', 'not found', 'someone else''s clip');
select throws_ok('select delete_upload(pg_temp.person(2), pg_temp.clip(99))', 'P0002', 'not found', 'gets the same answer as no clip');
select is(pg_temp.status(5), 'live', 'and stays');
select pg_temp.sign_in(1);
select throws_ok('select delete_upload(pg_temp.person(1), pg_temp.clip(1))', '42501', null, 'the app can''t delete past the function');
select throws_ok('delete from clips', '42501', null, 'or from the table');
select throws_ok('select * from files_to_delete', '42501', null, 'or read the list of files');
select throws_ok('select clear_old_clips(true)', '42501', null, 'or clean up');
select set_config('role', 'service_role', true);
select throws_ok($$ insert into files_to_delete (video_upload_id) values ('x') $$, '42501', null, 'only a deleted clip adds to the list');

select lives_ok(format('select delete_upload(pg_temp.person(1), pg_temp.clip(%s))', n), 'deletes one that is ' || status)
  from unnest(enum_range(null::clip_status)) with ordinality as s (status, n) where status <> 'removed';
select is((select count(*) from generate_series(1, 6) as n where pg_temp.status(n) is null and pg_temp.listed(n) = 1), 6::bigint,
  'each is gone, and its files are listed once');
select throws_ok('select delete_upload(pg_temp.person(1), pg_temp.clip(5))', 'P0002', 'not found', 'a second time finds nothing');
select is(pg_temp.listed(5), 1::bigint, 'and lists nothing twice');

-- What stays

reset role;
select results_eq($$ select proof_method, clip_id, user_id from licenses where proof_method like '%' || pg_temp.clip(5) || '%' $$,
  $$ values ('Accepted (deleted clip ' || pg_temp.clip(5) || ')', null::uuid, pg_temp.person(1)) $$,
  'the license stays and still says which clip it was for');
select is((select count(*) from clips where uploader_id = pg_temp.person(2) and status = 'live'), 3::bigint, 'nobody else''s live clip changed');

-- Details or a video that come after

select pg_temp.sign_in(1);
select throws_ok($$ select post_upload(pg_temp.clip(1), 'x', 900000001, '[]', null, true) $$, 'P0002', 'not found', 'late details are refused');
reset role;
update clips set status = 'in-review', video_playback_id = 'late' where video_upload_id = 'upload-1';
select is(pg_temp.status(1), null, 'a late video brings nothing back');

-- One of several live clips, and an account with the rest. 14 is covered only by a creator license.

select lives_ok('select delete_upload(pg_temp.person(2), pg_temp.clip(11))', 'one of several live clips can be deleted');
select is((select count(*) from clips where uploader_id = pg_temp.person(2) and status = 'live'), 2::bigint, 'the others stay live');
select pg_temp.add_clip(20, 3, 'live');
insert into licenses (kind, user_id, terms_version, proof_method)
  select 'creator', pg_temp.person(n), '1', 'Signed' from generate_series(2, 3) as n;
insert into clips (id, source, uploader_id, status, city_id, duration_seconds, video_upload_id, video_asset_id, video_playback_id,
    shows_nightlife, reviewed_at)
  select pg_temp.clip(n), 'creator-upload', pg_temp.person(case n when 14 then 2 else 3 end), 'live', 900000001, 20, 'upload-' || n,
    'asset-' || n, 'play-' || n, false, now() from unnest(array[14, 21]) as n;
select lives_ok('delete from auth.users where id = pg_temp.person(2)', 'an account with several live clips can be deleted');
select is((select count(*) from unnest(array[12, 13, 14]) as n where pg_temp.status(n) is null and pg_temp.listed(n) = 1), 3::bigint,
  'its clips are gone, and all their files are listed');
select is((select count(*) from unnest(array[20, 21]) as n where pg_temp.status(n) = 'live'), 2::bigint, 'someone else''s stay live');
select is((select count(*) from licenses where proof_method like '%' || pg_temp.clip(12) || '%'), 1::bigint, 'and its licenses stay');

-- Reported, or removed by us

select pg_temp.add_clip(30, 1, 'live');
insert into reports (reporter_id, clip_id, reason) values (pg_temp.person(3), pg_temp.clip(30), 'scam');
select is_empty('select delete_upload(pg_temp.person(1), pg_temp.clip(30))', 'a reported clip gives no files to delete');
select delete_upload(pg_temp.person(1), pg_temp.clip(7));
select results_eq($$ select id, status::text, deleted_at is not null from clips where uploader_id = pg_temp.person(1) order by id $$,
  $$ values (pg_temp.clip(7), 'removed', true), (pg_temp.clip(30), 'removed', true) $$, 'it is kept, and so is one we removed');
select throws_ok('select delete_upload(pg_temp.person(1), pg_temp.clip(30))', 'P0002', 'not found', 'deleting it again finds nothing');
select pg_temp.sign_in(1);
select is_empty('select id from clips where uploader_id = pg_temp.person(1)', 'its uploader no longer sees it');
reset role;

-- Cleaning up. 40 is abandoned, 41 is too new, 42 has its details, 43 is a short.

update clips set deleted_at = now() - interval '31 days' where deleted_at is not null;
insert into clips (id, source, uploader_id, status, video_upload_id, confirmed_ownership_at, created_at)
  select pg_temp.clip(n), case n when 43 then 'strae-short' else 'user-upload' end::clip_source,
    case n when 43 then null else pg_temp.person(1) end, 'uploading', 'upload-' || n, case n when 42 then now() end,
    now() - case n when 41 then interval '23 hours' else interval '25 hours' end
  from generate_series(40, 43) as n;
select results_eq('select * from clear_old_clips() order by 1',
  $$ values (pg_temp.clip(7), 'deleted by its uploader'), (pg_temp.clip(40), 'abandoned') $$, 'lists what is due, but never one with an open report');
select is(pg_temp.status(40), 'uploading', 'and only lists it');
select private.handle_report((select id from reports), 'A scam', false, 'strike');
select is((select user_id from strikes), pg_temp.person(1), 'its uploader can still get a strike');
select is((select count(*) from clear_old_clips(true)), 3::bigint, 'once the report is closed, that clip goes too');
select is_empty('select * from clear_old_clips(true)', 'cleaning up twice finds nothing');
select is((select count(*) from unnest(array[41, 42, 43]) as n where pg_temp.status(n) = 'uploading'), 3::bigint, 'the others stay');

select * from finish();
rollback;
