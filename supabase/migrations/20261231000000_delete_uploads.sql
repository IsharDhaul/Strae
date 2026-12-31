-- Deleting clips and their video files (C3 part 5 in docs/phase-1.md, PRD section 6.7). delete-upload and
-- the clean-up command in pipeline/video/ finish the list of files.

create table files_to_delete (
  id uuid primary key default gen_random_uuid(),
  video_upload_id text,
  video_asset_id text,
  listed_at timestamptz not null default now(),
  check (num_nonnulls(video_upload_id, video_asset_id) > 0)
);
comment on table files_to_delete is
  'Mux files of clips that were deleted. A row leaves only when the file is gone, or its upload link ended with no file. Never add whose it was. Server only.';
create index on files_to_delete (listed_at);

alter table files_to_delete enable row level security;
revoke all on files_to_delete from public, anon, authenticated, service_role;
-- Rows are added by the trigger below and by nothing else.
grant select, delete on files_to_delete to service_role;

-- By now the row is locked and as new as it gets, so a video that arrived a moment ago is listed too.
create function private.list_files() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.files_to_delete (video_upload_id, video_asset_id) values (old.video_upload_id, old.video_asset_id);
  return old;
end $$;
create trigger list_files before delete on public.clips
  for each row when (num_nonnulls(old.video_upload_id, old.video_asset_id) > 0) execute function private.list_files();

-- Deleting a clip empties clip_id on its license. This runs inside that same change: changing the license
-- separately, while an account is being deleted, can fail because its person is already gone.
create function private.keep_clip_id() returns trigger language plpgsql set search_path = '' as $$
begin
  new.proof_method := new.proof_method || ' (deleted clip ' || old.clip_id || ')';
  return new;
end $$;
create trigger keep_clip_id before update of clip_id on public.licenses
  for each row when (old.clip_id is not null and new.clip_id is null) execute function private.keep_clip_id();
revoke execute on function private.list_files, private.keep_clip_id from public, anon, authenticated;

alter table clips add column deleted_at timestamptz;
comment on column clips.deleted_at is
  'When its uploader deleted it while it had an open report or after we removed it. It is kept as evidence for a while, and nobody can see it in the app.';
alter table clips add constraint deleted_clips_are_removed check (deleted_at is null or status = 'removed');

alter policy "signed in: read live, uploader: read own" on clips
  using ((uploader_id = (select auth.uid()) and deleted_at is null)
    or (status = 'live'
      and (not shows_nightlife or (select private.is_adult()))
      and (uploader_id is null or uploader_id not in (select private.blocked_ids()))));

create function public.delete_upload(person uuid, clip_id uuid) returns setof public.files_to_delete
language plpgsql security definer set search_path = '' as $$
declare
  clip public.clips;
begin
  -- Waits for details or a video that are being saved right now. Whatever comes later finds no clip.
  select * into clip from public.clips as c
    where c.id = delete_upload.clip_id and c.uploader_id = person and c.deleted_at is null for update;
  if not found then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  if clip.status = 'removed'
     or exists (select 1 from public.reports as r where r.clip_id = clip.id and r.handled_at is null) then
    update public.clips as c set status = 'removed', deleted_at = now() where c.id = clip.id;
    return;
  end if;
  delete from public.clips as c where c.id = clip.id;
  return query select f.* from public.files_to_delete as f
    where f.video_upload_id = clip.video_upload_id or f.video_asset_id = clip.video_asset_id;
end $$;
comment on function public.delete_upload is
  'Deletes someone''s own clip and returns its files at Mux. A clip with an open report, or one we removed, is hidden instead and returns none. Server only.';

create function public.clear_old_clips(for_real boolean default false) returns table (clip_id uuid, why text)
language plpgsql security definer set search_path = '' as $$
begin
  for clear_old_clips.clip_id, why in
    select c.id, case when c.deleted_at is null then 'abandoned' else 'deleted by its uploader' end
      from public.clips as c
      where (c.source <> 'strae-short' and c.status in ('uploading', 'processing')
          and c.confirmed_ownership_at is null and c.created_at < now() - interval '24 hours')
        or (c.deleted_at < now() - interval '30 days'
          and not exists (select 1 from public.reports as r where r.clip_id = c.id and r.handled_at is null))
      order by c.created_at
      -- Reads a clip again if it was just changed, so one that gets its details right now is left alone.
      for update of c
  loop
    if for_real then
      delete from public.clips as c where c.id = clear_old_clips.clip_id;
    end if;
    return next;
  end loop;
end $$;
comment on function public.clear_old_clips is
  'Deletes uploads abandoned for 24 hours, and clips their uploader deleted 30 days ago that have no open report. Without for_real it only lists them. Server only.';

revoke execute on function public.delete_upload, public.clear_old_clips from public, anon, authenticated;
grant execute on function public.delete_upload, public.clear_old_clips to service_role;
