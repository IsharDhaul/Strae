-- Posting a clip from the phone (C3 part 4 in docs/phase-1.md, PRD section 6.7). create-upload calls the
-- first two functions with the secret key. The app calls post_upload as the person.

-- Null when they may post, or the reason they may not. C7 replaces the private list.
create function public.check_uploader(person uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when not exists (select 1 from public.users as u
      where u.id = person and u.birth_date <= current_date - interval '18 years') then 'not allowed'
    when not coalesce((select c.value ? person::text from public.config as c where c.key = 'uploader_ids'), false)
      then 'not allowed'
    when not exists (select 1 from public.consents as c
      where c.user_id = person and c.document = 'upload-terms' and c.withdrawn_at is null) then 'terms not accepted'
    -- An upload link lasts an hour. After that a clip that never arrived can't, so it stops counting.
    when (select count(*) from public.clips as c
      where c.uploader_id = person and c.confirmed_ownership_at is null and c.created_at > now() - interval '1 hour'
        and c.status in ('uploading', 'processing'))
      -- Room for 20 clips posted one after another, and for trying each again.
      >= coalesce((select (c.value #>> '{}')::integer from public.config as c where c.key = 'unfinished_uploads'), 40)
      then 'too many tries'
  end;
$$;
comment on function public.check_uploader is
  'Whether someone may start an upload. The private list is in config under uploader_ids, an array of user IDs, and the limit under unfinished_uploads. Server only.';

create function public.start_upload(person uuid, upload_id text, seconds real) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  reason text;
  clip_id uuid;
begin
  -- One at a time for each person, so two requests at once can't both take the last place.
  perform 1 from public.users as u where u.id = person for update;
  reason := public.check_uploader(person);
  if reason is not null then
    raise exception '%', reason using errcode = '42501';
  end if;
  insert into public.clips (source, uploader_id, video_upload_id, duration_seconds)
    values ('user-upload', person, upload_id, seconds) returning id into clip_id;
  return clip_id;
end $$;
comment on function public.start_upload is
  'Saves the clip before its upload link is handed out. The length is what the phone says, until Mux sends the real one. Server only.';

revoke execute on function public.check_uploader, public.start_upload from public, anon, authenticated;
grant execute on function public.check_uploader, public.start_upload to service_role;

create function public.post_upload(
  clip_id uuid, caption text, city_id integer, places jsonb, cover_second real, confirms_ownership boolean
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  clip public.clips;
  terms text;
begin
  -- Holds the row until the end, so video-webhook either sees these details or is seen here.
  select * into clip from public.clips as c where c.id = post_upload.clip_id and c.uploader_id = me for update;
  if not found then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  -- Already posted, or already rejected because of its video. The app reads which one it was.
  if clip.confirmed_ownership_at is not null or clip.status not in ('uploading', 'processing') then
    return;
  end if;

  select c.version into terms from public.consents as c
    where c.user_id = me and c.document = 'upload-terms' and c.withdrawn_at is null
    order by c.accepted_at desc limit 1;
  if terms is null then
    raise exception 'terms not accepted' using errcode = '42501';
  end if;
  if confirms_ownership is not true then
    raise exception 'ownership not confirmed' using errcode = '22023';
  end if;
  if caption is null or char_length(caption) > 150 then
    raise exception 'caption too long' using errcode = '22023';
  end if;
  if not exists (select 1 from public.cities as c where c.id = post_upload.city_id) then
    raise exception 'no such city' using errcode = '22023';
  end if;
  if places is null or jsonb_typeof(places) <> 'array' then
    raise exception 'not a list of places' using errcode = '22023';
  end if;
  -- Half a second to spare, because the finished video can be a little shorter than the trim.
  if cover_second < 0 or cover_second > clip.duration_seconds + 0.5
     or exists (select 1 from jsonb_to_recordset(places) as p (place_id uuid, at_second real)
       where p.place_id is null or p.at_second is null or p.at_second < 0 or p.at_second > clip.duration_seconds + 0.5) then
    raise exception 'outside the clip' using errcode = '22023';
  end if;

  insert into public.clip_places (clip_id, place_id, at_second, is_confirmed)
    select clip.id, p.place_id, min(p.at_second), true
    from jsonb_to_recordset(places) as p (place_id uuid, at_second real)
    group by p.place_id;
  insert into public.licenses (kind, clip_id, user_id, terms_version, proof_method)
    values ('upload', clip.id, me, terms, 'Accepted the upload terms and confirmed ownership in the app');
  update public.clips as c set
    caption = post_upload.caption,
    city_id = post_upload.city_id,
    -- Mux has no picture for the very end of a video. Null stays null, which means the first frame.
    cover_second = case when post_upload.cover_second is not null
      then least(post_upload.cover_second, greatest(clip.duration_seconds - 0.1, 0)) end,
    confirmed_ownership_at = now(),
    -- With no video yet, video-webhook moves the clip on when it comes.
    status = case when clip.video_playback_id is null then clip.status else 'in-review' end
    where c.id = clip.id;
end $$;
comment on function public.post_upload is
  'Saves a clip''s caption, city, places, cover, ownership tick and upload license together, once. places is a list of place_id and at_second. The clip goes to review if its video is ready.';
revoke execute on function public.post_upload from public, anon;
grant execute on function public.post_upload to authenticated;
