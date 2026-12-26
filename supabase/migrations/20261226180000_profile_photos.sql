-- Somewhere to keep profile photos (B1 in docs/phase-1.md). Anyone who has a photo's address can open
-- it, which is what lets phones keep a copy. The address holds the person's ID and a random part, and
-- only people allowed to find them are ever given it.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('profile-photos', 'profile-photos', true, 5 * 1024 * 1024, '{image/jpeg,image/png}');

-- Changing a photo deletes the ones before it, so more than a few means something is wrong.
create function private.has_room_for_photo() returns boolean
language sql stable security definer set search_path = '' as $$
  select count(*) < 10 from storage.objects
  where bucket_id = 'profile-photos' and (storage.foldername(name))[1] = auth.uid()::text;
$$;
revoke execute on function private.has_room_for_photo from public;
grant execute on function private.has_room_for_photo to authenticated;

-- Each person has a folder named after their ID. Nobody can list anyone else's.
create policy "profile photos: see your own" on storage.objects for select to authenticated
  using (bucket_id = 'profile-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "profile photos: add to your own" on storage.objects for insert to authenticated
  with check (bucket_id = 'profile-photos' and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select private.has_room_for_photo()));
create policy "profile photos: delete your own" on storage.objects for delete to authenticated
  using (bucket_id = 'profile-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

alter table public.users add constraint users_photo_path_is_own
  check (photo_path ~ ('^' || id || '/[a-z0-9-]+\.(jpg|png)$'));
comment on column public.users.photo_path is 'In the profile-photos bucket, always in the person''s own folder.';
