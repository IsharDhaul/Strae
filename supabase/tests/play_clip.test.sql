-- Which clips the database gives play-clip (C3), which reads them as the person asking. What it then does
-- with a removed clip, or one with no video, is tested in pipeline/video/play-clip.test.ts.

begin;
set local client_min_messages = warning;
create extension if not exists pgtap with schema extensions;
select plan(9);

-- Sets the sample data aside. The rollback at the end puts it back.
truncate users, cities, places, clips cascade;
delete from auth.users;

create function pg_temp.person(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000007' || lpad(n::text, 2, '0'))::uuid;
$$;
create function pg_temp.clip(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000008' || lpad(n::text, 2, '0'))::uuid;
$$;
create function pg_temp.sign_in(n int) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', pg_temp.person(n), 'role', 'authenticated')::text, true);
$$;
-- The columns play-clip reads. The numbers are the clips below.
create function pg_temp.readable() returns int[] language sql as $$
  select coalesce(array_agg(right(id::text, 2)::int order by id), '{}')
  from (select id, status, video_playback_id, cover_second from clips) as c;
$$;

-- 1 posts, 2 is a stranger, 3 is 17, 4 is blocked by 1, and 5 has blocked 1.
insert into auth.users (id, email) select pg_temp.person(n), 'play' || n || '@example.com' from generate_series(1, 5) as n;
insert into users (id, name, username, birth_date, sign_up_method)
  select pg_temp.person(n), 'Person ' || n, 'play_' || n,
    case n when 3 then current_date - interval '17 years' else '1999-01-01' end, 'email'
  from generate_series(1, 5) as n;
insert into blocks (blocker_id, blocked_id) values
  (pg_temp.person(1), pg_temp.person(4)), (pg_temp.person(5), pg_temp.person(1));
insert into cities (id, name, country_code, country, latitude, longitude) values
  (900000001, 'Testville', 'US', 'United States', 44, -70);

-- 1 is live and 2 is live nightlife. 3 to 8 never went live. 9 is a live short, which nobody posted.
insert into clips (id, source, uploader_id, status, city_id, duration_seconds, video_playback_id, shows_nightlife,
  confirmed_ownership_at, reviewed_at)
  select pg_temp.clip(n::int), 'user-upload', pg_temp.person(1), status::clip_status, 900000001, 20, 'play-' || n, n = 2, now(), now()
  from unnest(array['in-review', 'in-review', 'uploading', 'processing', 'in-review', 'team-only', 'rejected', 'removed'])
    with ordinality as c (status, n);
insert into clips (id, source, status, city_id, duration_seconds, video_playback_id, shows_nightlife, reviewed_at) values
  (pg_temp.clip(9), 'strae-short', 'in-review', 900000001, 20, 'play-9', false, now());
insert into licenses (clip_id, user_id, kind, terms_version, proof_method)
  select id, uploader_id, (case when source = 'strae-short' then 'stock' else 'upload' end)::license_kind, 'x', 'x' from clips;
update clips set status = 'live' where id in (pg_temp.clip(1), pg_temp.clip(2), pg_temp.clip(9));

select pg_temp.sign_in(2);
select is(pg_temp.readable(), '{1,2,9}', 'a stranger reads live clips, and nothing unfinished, rejected or removed');
select pg_temp.sign_in(3);
select is(pg_temp.readable(), '{1,9}', 'under 18, no nightlife');
select pg_temp.sign_in(4);
select is(pg_temp.readable(), '{9}', 'someone the uploader blocked reads none of their clips');
select pg_temp.sign_in(5);
select is(pg_temp.readable(), '{9}', 'nor does someone who blocked the uploader');
select pg_temp.sign_in(1);
select is(pg_temp.readable(), '{1,2,3,4,5,6,7,8,9}', 'the uploader reads all of their own, whatever its status');

reset role;
delete from licenses where clip_id = pg_temp.clip(9);
update clips set status = 'removed' where id = pg_temp.clip(9);
select pg_temp.sign_in(1);
select is(pg_temp.readable(), '{1,2,3,4,5,6,7,8}', 'a short that was taken down is read by nobody');

reset role;
select set_config('role', 'anon', true), set_config('request.jwt.claims', '{"role": "anon"}', true);
select throws_ok('select id, status, video_playback_id, cover_second from clips', '42501', null, 'signed out, no clip can be read');

reset role;
select pg_temp.sign_in(2);
select throws_ok($$ update clips set status = 'live' $$, '42501', null, 'nobody can put a clip live from the app');
select is(
  (select count(*)::int from clips where id in (pg_temp.clip(5), pg_temp.clip(99))), 0,
  'a hidden clip and one that does not exist look the same');

select * from finish();
rollback;
