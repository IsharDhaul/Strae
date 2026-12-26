-- Profile photos (B1): whose folder is whose. The storage service itself is not tested here.

begin;
set local client_min_messages = warning;
create extension if not exists pgtap with schema extensions;
select plan(10);

-- Sets the sample data aside. The rollback at the end puts it back.
truncate users, cities, places, clips cascade;
delete from auth.users;

create function pg_temp.person(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000018' || lpad(n::text, 2, '0'))::uuid;
$$;
create function pg_temp.sign_in(n int) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', pg_temp.person(n), 'role', 'authenticated')::text, true);
$$;
create function pg_temp.add(n int, file text) returns void language sql as $$
  insert into storage.objects (bucket_id, name) values ('profile-photos', pg_temp.person(n) || '/' || file);
$$;

insert into auth.users (id, email) select pg_temp.person(n), 'photo' || n || '@example.com' from generate_series(1, 2) as n;
insert into users (id, name, username, birth_date, sign_up_method)
  select pg_temp.person(n), 'Person ' || n, 'photo_' || n, '2000-01-01', 'email' from generate_series(1, 2) as n;

select results_eq($$ select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'profile-photos' $$,
  $$ values (true, 5242880::bigint, '{image/jpeg,image/png}'::text[]) $$, 'photos only, up to 5 MB');

select pg_temp.sign_in(1);
select lives_ok($$ select pg_temp.add(1, 'a.jpg') $$, 'into your own folder');
select throws_ok($$ select pg_temp.add(2, 'a.jpg') $$, '42501', null, 'never into someone else''s');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('profile-photos', 'a.jpg') $$, '42501', null, 'nor outside a folder');
select lives_ok($$ update users set photo_path = pg_temp.person(1) || '/a.jpg' $$, 'your own photo on your profile');
select throws_ok($$ update users set photo_path = pg_temp.person(2) || '/a.jpg' $$, '23514', null, 'never someone else''s');
select lives_ok($$ select pg_temp.add(1, n || '.jpg') from generate_series(1, 9) as n $$, 'ten fit');
select throws_ok($$ select pg_temp.add(1, 'b.jpg') $$, '42501', null, 'and no more');

select pg_temp.sign_in(2);
select is_empty('select * from storage.objects', 'nobody can list someone else''s photos');
select set_config('role', 'anon', true);
select throws_ok($$ select pg_temp.add(1, 'c.jpg') $$, '42501', null, 'signed out: refused');

select * from finish();
rollback;
