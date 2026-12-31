-- Reviewing clips (C4 part 2 in docs/phase-1.md, PRD sections 6.7 and 11). review-clip calls these with the
-- secret key, and each one checks the reviewer again by itself.

-- ---------- Who may review ----------

create function public.is_reviewer(person uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select c.value ? person::text from public.config as c where c.key = 'reviewer_ids'), false)
    -- The queue shows nightlife, which nobody under 18 may see.
    and exists (select 1 from public.users as u where u.id = person and u.birth_date <= current_date - interval '18 years');
$$;
comment on function public.is_reviewer is
  'Whether someone may review clips. The private list is in config under reviewer_ids, an array of user IDs. No list means nobody. Server only.';

create function private.check_reviewer(person uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_reviewer(person) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
end $$;

-- "sample-1" and the "sample" in seed.sql stand in for upload terms that aren't published yet.
create function private.is_real_version(version text) returns boolean
language sql immutable set search_path = '' as $$
  select btrim(version) <> '' and version !~* '^\s*sample';
$$;

-- ---------- The queue ----------

create function public.get_review_queue(person uuid, skip integer default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.check_reviewer(person);
  return jsonb_build_object(
    'count', (select count(*) from public.clips as c where c.status = 'in-review'),
    'clips', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', c.id,
        'source', c.source,
        'addedAt', c.created_at,
        'caption', c.caption,
        'seconds', c.duration_seconds,
        'city', (select jsonb_build_object('name', i.name, 'country', i.country) from public.cities as i where i.id = c.city_id),
        'places', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'kind', p.kind,
              'isClosed', p.is_closed, 'atSecond', cp.at_second) order by cp.at_second, p.name), '[]')
          from public.clip_places as cp join public.places as p on p.id = cp.place_id where cp.clip_id = c.id),
        'tags', (select nullif(g.tags, '{}') from public.clip_signals as g where g.clip_id = c.id),
        'licenseVersion', (select l.terms_version from public.licenses as l
          where l.revoked_at is null
            and (l.clip_id = c.id or (l.kind = 'creator' and l.clip_id is null and l.user_id = c.uploader_id))
          order by private.is_real_version(l.terms_version) desc, l.accepted_at desc limit 1),
        'uploader', (select u.username from public.users as u where u.id = c.uploader_id),
        'short', (select jsonb_build_object(
            'words', (select coalesce(jsonb_agg(s.shot ->> 'screenText' order by s.n), '[]')
              from jsonb_array_elements(t.shot_list -> 'segments') with ordinality as s (shot, n)
              where s.shot ->> 'screenText' is not null),
            -- Shorts sent before the mark was saved don't have it, so all of their footage needs a look.
            'footage', (select coalesce(jsonb_agg(jsonb_build_object('author', f.credit ->> 'author', 'url', f.credit ->> 'url',
                'checkByEye', coalesce((f.credit ->> 'checkByEye')::boolean, true)) order by f.n), '[]')
              from jsonb_array_elements(t.footage) with ordinality as f (credit, n)),
            'music', t.music_credit)
          from public.strae_shorts as t where t.clip_id = c.id),
        -- review-clip turns these two into links, and never passes them on.
        'playbackId', c.video_playback_id,
        'coverSecond', c.cover_second
      ) order by c.created_at, c.id), '[]')
      from (select * from public.clips as q where q.status = 'in-review'
        -- 20, because each clip needs two signed links and a function gets little processor time.
        order by q.created_at, q.id limit 20 offset greatest(skip, 0)) as c));
end $$;
comment on function public.get_review_queue is
  'How many clips wait for review, and 20 of them, oldest first. An uploader is only a username here. Server only.';

-- ---------- Deciding ----------

-- Holds the clip until the end, so a second reviewer or its uploader waits and then finds it changed.
create function private.lock_clip(clip_id uuid, wanted public.clip_status) returns public.clips
language plpgsql security definer set search_path = '' as $$
declare
  clip public.clips;
begin
  select * into clip from public.clips as c where c.id = lock_clip.clip_id for update;
  if not found then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  if clip.status <> wanted then
    raise exception '%', case wanted when 'live' then 'not live' else 'not in review' end using errcode = '55000';
  end if;
  return clip;
end $$;

create function private.tidy_reason(reason text) returns text
language plpgsql immutable set search_path = '' as $$
begin
  reason := btrim(reason, E' \t\r\n');
  if reason is null or char_length(reason) not between 1 and 200 then
    raise exception 'reason needs 1 to 200 characters' using errcode = '22023';
  end if;
  return reason;
end $$;

create function public.approve_clip(
  person uuid, clip_id uuid, shows_nightlife boolean, caption text default null, remove_places uuid[] default '{}'
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  clip public.clips;
  is_short boolean;
begin
  perform private.check_reviewer(person);
  clip := private.lock_clip(clip_id, 'in-review');
  is_short := clip.source = 'strae-short';
  remove_places := coalesce(remove_places, '{}');

  if num_nulls(clip.city_id, clip.duration_seconds, clip.video_playback_id) > 0 then
    raise exception 'clip is not complete' using errcode = '55000';
  end if;
  if shows_nightlife is null then
    raise exception 'say if it shows nightlife' using errcode = '22023';
  end if;
  if is_short then
    caption := btrim(caption, E' \t\r\n');
    if caption is null or char_length(caption) not between 1 and 150 then
      raise exception 'caption needs 1 to 150 characters' using errcode = '22023';
    end if;
  elsif caption is not null or cardinality(remove_places) > 0 then
    raise exception 'an upload can not be changed' using errcode = '22023';
  end if;

  -- Holds the license too. One that is ended right now then waits, and takes the clip down once it is live.
  perform 1 from public.licenses as l
    where l.revoked_at is null
      and (l.clip_id = clip.id or (l.kind = 'creator' and l.clip_id is null and l.user_id = clip.uploader_id))
      and (is_short or private.is_real_version(l.terms_version))
    for share;
  if not found then
    raise exception 'no real license' using errcode = '55000';
  end if;

  if exists (select 1 from unnest(remove_places) as r (id)
      where not exists (select 1 from public.clip_places as cp where cp.clip_id = clip.id and cp.place_id = r.id)) then
    raise exception 'place is not on this clip' using errcode = '22023';
  end if;
  delete from public.clip_places as cp where cp.clip_id = clip.id and cp.place_id = any (remove_places);
  if not shows_nightlife and exists (select 1 from public.clip_places as cp join public.places as p on p.id = cp.place_id
      where cp.clip_id = clip.id and p.kind = 'nightlife') then
    raise exception 'names a nightlife place' using errcode = '22023';
  end if;

  update public.clips as c set
    status = 'live',
    caption = case when is_short then approve_clip.caption else c.caption end,
    shows_nightlife = approve_clip.shows_nightlife,
    reviewed_at = now(),
    reviewed_by = person
    where c.id = clip.id;
end $$;
comment on function public.approve_clip is
  'Makes a clip in review live, once. Only a short gets a caption here, and only a short can lose places. An upload needs an active license whose version is real. Server only.';

create function public.reject_clip(person uuid, clip_id uuid, reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_reviewer(person);
  perform private.lock_clip(clip_id, 'in-review');
  update public.clips as c
    set status = 'rejected', status_reason = private.tidy_reason(reason), reviewed_at = now(), reviewed_by = person
    where c.id = reject_clip.clip_id;
end $$;
comment on function public.reject_clip is 'Rejects a clip in review, once. Its uploader reads the reason. Server only.';

create function public.take_down_clip(person uuid, clip_id uuid, reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_reviewer(person);
  perform private.lock_clip(clip_id, 'live');
  -- reviewed_at and reviewed_by keep saying who approved it.
  update public.clips as c set status = 'removed', status_reason = private.tidy_reason(reason) where c.id = take_down_clip.clip_id;
end $$;
comment on function public.take_down_clip is
  'Removes a live clip, as private.handle_report does, but leaves its reports open. Its uploader reads the reason. Server only.';

revoke execute on function public.is_reviewer, public.get_review_queue, public.approve_clip, public.reject_clip, public.take_down_clip,
  private.check_reviewer, private.is_real_version, private.lock_clip, private.tidy_reason from public, anon, authenticated;
grant execute on function public.is_reviewer, public.get_review_queue, public.approve_clip, public.reject_clip, public.take_down_clip
  to service_role;

-- ---------- What the app can read ----------

-- Everyone signed in can read a live clip, and reviewed_by would tell them who approved it. So the app gets a
-- fixed list of columns. A COLUMN ADDED TO clips LATER IS HIDDEN FROM THE APP until a migration grants it:
-- grant select (new_column) on clips to authenticated. select * on clips fails in the app for the same reason.
revoke select on clips from authenticated;
grant select (id, source, uploader_id, status, status_reason, caption, city_id, duration_seconds, video_upload_id, video_asset_id,
  video_playback_id, cover_second, shows_nightlife, confirmed_ownership_at, reviewed_at, like_count, created_at, published_at, deleted_at)
  on clips to authenticated;
comment on table clips is
  'The app can read only the columns granted to it, never reviewed_by. A new column stays hidden from the app until a migration grants it.';

comment on column clips.reviewed_at is
  'When a person approved or rejected it. A live clip always has this, whoever posted it. Empty on a clip that was rejected because of its video.';
comment on column clips.reviewed_by is 'Who approved or rejected it. The app can''t read this.';
