-- Photos of cities and sights (S20): only our pipeline writes them. The storage service itself is not tested here.

begin;
set local client_min_messages = warning;
create extension if not exists pgtap with schema extensions;
select plan(9);

-- Sets the sample data aside. The rollback at the end puts it back.
truncate users, cities, places, clips cascade;

insert into cities (id, name, country_code, country, latitude, longitude) values (1, 'Sample', 'PT', 'Portugal', 38.7, -9.1);
insert into storage.objects (bucket_id, name) values ('place-photos', 'cities/1/pixabay-1.jpg');

select results_eq($$ select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'place-photos' $$,
  $$ values (true, 5242880::bigint, '{image/jpeg}'::text[]) $$, 'JPEG only, up to 5 MB');
select throws_ok($$ update cities set photo_source = 'javascript:alert(1)' $$, '23514', null, 'the source is a web page');
select throws_ok($$ update cities set photo_url = 'https://example.com/1.jpg' $$, '23514', null, 'no photo without its credit');
select lives_ok($$ update cities set photo_url = 'https://example.com/1.jpg', photo_credit = 'Sample / Pixabay', photo_source = 'https://example.com/1' $$, 'a photo with both');

select set_config('role', 'authenticated', true),
       set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000002001", "role": "authenticated"}', true);
select is_empty('select * from storage.objects', 'nobody can list the photos');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('place-photos', 'cities/1/mine.jpg') $$, '42501', null, 'a person can''t add one');
select throws_ok($$ update cities set photo_url = null $$, '42501', null, 'or change a city''s');
select throws_ok($$ update places set photo_source = null $$, '42501', null, 'or a place''s');
select set_config('role', 'anon', true);
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('place-photos', 'cities/1/mine.jpg') $$, '42501', null, 'signed out: refused');

select * from finish();
rollback;
