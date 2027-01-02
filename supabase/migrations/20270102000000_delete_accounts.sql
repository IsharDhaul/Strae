-- Deleting an account (B9 in docs/phase-1.md, PRD section 6.7). delete-account removes the sign-in, and
-- every table follows by itself. This keeps the one thing that has to outlive the account.

-- A clip kept as evidence has no uploader once their account is gone.
alter table public.clips drop constraint clips_check;
alter table public.clips add constraint only_shorts_have_no_uploader check (
  case when source = 'strae-short' then uploader_id is null else uploader_id is not null or deleted_at is not null end);

-- The same rule as delete_upload, so deleting the whole account can't erase what deleting a clip can't.
create function private.keep_evidence() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.clips as c
    set uploader_id = null, status = 'removed', deleted_at = coalesce(c.deleted_at, now())
    where c.uploader_id = old.id
      and (c.status = 'removed'
        or exists (select 1 from public.reports as r where r.clip_id = c.id and r.handled_at is null));
  return old;
end $$;
comment on function private.keep_evidence is
  'Before an account goes: its clips with an open report, or that we removed, stay hidden without an owner. clear_old_clips deletes them after 30 days, once no report is open.';
create trigger keep_evidence before delete on public.users
  for each row execute function private.keep_evidence();
revoke execute on function private.keep_evidence from public, anon, authenticated;

comment on column public.clips.deleted_at is
  'When its uploader deleted it, or their whole account, while it had an open report or after we removed it. It is kept as evidence for a while, and nobody can see it in the app.';
