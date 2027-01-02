-- Deleting an account (B9): what goes, and what stays for other people or as evidence.

begin;
set local client_min_messages = warning;
create extension if not exists pgtap with schema extensions;
select plan(17);

-- Sets the sample data aside. The rollback at the end puts it back.
truncate users, cities, places, clips, licenses, config, files_to_delete cascade;
delete from auth.users;

create function pg_temp.person(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000021' || lpad(n::text, 2, '0'))::uuid;
$$;
create function pg_temp.clip(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000022' || lpad(n::text, 2, '0'))::uuid;
$$;
create function pg_temp.trip(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000023' || lpad(n::text, 2, '0'))::uuid;
$$;

insert into auth.users (id, email) select pg_temp.person(n), 'gone-' || n || '@example.com' from generate_series(1, 3) as n;
insert into users (id, username, name, birth_date, sign_up_method) select pg_temp.person(n), 'gone_' || n, 'Person', '1998-01-01', 'email' from generate_series(1, 3) as n;
insert into cities (id, name, country_code, country, latitude, longitude) values (900000001, 'Testville', 'US', 'United States', 44, -70);

-- Person 1 leaves. 1 is an ordinary clip, 2 is reported, 3 was removed by us, 4 was reported but that is
-- closed, and 5 is reported and was already deleted by them. Person 2 has a reported clip too.
insert into clips (id, source, uploader_id, status, city_id, caption, video_upload_id)
  select pg_temp.clip(n), 'user-upload', pg_temp.person(case n when 6 then 2 else 1 end), case n when 3 then 'removed' else 'in-review' end::clip_status,
    900000001, 'Clip ' || n, 'upload-' || n
  from generate_series(1, 6) as n;
insert into licenses (kind, clip_id, user_id, terms_version, proof_method)
  select 'upload', pg_temp.clip(n), pg_temp.person(1), '1', 'Accepted' from generate_series(1, 2) as n;
insert into reports (reporter_id, clip_id, reason, handled_at) select pg_temp.person(3), pg_temp.clip(n), 'scam', case n when 4 then now() end
  from unnest(array[2, 4, 5, 6]) as n;
update clips set status = 'removed', deleted_at = now() - interval '40 days' where id = pg_temp.clip(5);

-- A trip of their own, and one they run with person 2.
insert into trips (id, owner_id, name, city_id) select pg_temp.trip(n), pg_temp.person(1), 'Trip', 900000001 from generate_series(1, 2) as n;
insert into trip_members (trip_id, user_id) values (pg_temp.trip(2), pg_temp.person(2));
insert into chat_messages (trip_id, sender_id, kind, body) values (pg_temp.trip(2), pg_temp.person(1), 'message', 'Hello');
insert into friendships (requester_id, addressee_id) values (pg_temp.person(1), pg_temp.person(2));

select throws_ok($$ update clips set uploader_id = null where id = pg_temp.clip(1) $$, '23514', null, 'an ordinary clip always has an uploader');
select throws_ok($$ insert into clips (source, uploader_id) values ('strae-short', pg_temp.person(2)) $$, '23514', null, 'and a short never does');
select lives_ok($$ delete from auth.users where id = pg_temp.person(1) $$, 'an account with reported clips can be deleted');

select is_empty($$ select id from users where id = pg_temp.person(1) $$, 'the person is gone');
select is((select count(*) from friendships), 0::bigint, 'and so are their friendships');
select is_empty($$ select id from clips where id in (pg_temp.clip(1), pg_temp.clip(4)) $$, 'ordinary clips are gone, one with a closed report too');
select is((select count(*) from files_to_delete where video_upload_id in ('upload-1', 'upload-4')), 2::bigint, 'and their files are listed');
select results_eq($$ select id, status::text, uploader_id, deleted_at is not null from clips where id in (pg_temp.clip(2), pg_temp.clip(3), pg_temp.clip(5)) order by id $$,
  $$ values (pg_temp.clip(2), 'removed', null::uuid, true), (pg_temp.clip(3), 'removed', null, true), (pg_temp.clip(5), 'removed', null, true) $$,
  'a reported one and one we removed stay hidden, without saying whose they were');
select is((select deleted_at < now() - interval '39 days' from clips where id = pg_temp.clip(5)), true, 'one deleted earlier keeps its date');
select is((select count(*) from licenses where user_id is null), 2::bigint, 'licenses stay, without the person');
select is((select uploader_id from clips where id = pg_temp.clip(6)), pg_temp.person(2), 'nobody else''s clip changed');
select is_empty($$ select id from trips where id = pg_temp.trip(1) $$, 'a trip with nobody left is gone');
select is((select owner_id from trips where id = pg_temp.trip(2)), pg_temp.person(2), 'a shared one passes on');
select results_eq($$ select body, sender_id from chat_messages where trip_id = pg_temp.trip(2) and kind = 'message' $$, $$ values ('Hello', null::uuid) $$, 'with what they wrote, but not their name');

select is_empty('select * from clear_old_clips(true)', 'evidence stays while a report is open');
select private.handle_report(r.id, 'A scam') from reports as r where r.clip_id = pg_temp.clip(5);
select results_eq('select clip_id from clear_old_clips(true)', 'select pg_temp.clip(5)', 'and goes 30 days on, once it is closed');
update clips set deleted_at = now() - interval '31 days' where id = pg_temp.clip(3);
select results_eq('select clip_id from clear_old_clips(true)', 'select pg_temp.clip(3)', 'so does one we removed');

select * from finish();
rollback;
