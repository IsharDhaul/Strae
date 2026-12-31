-- The words on screen in a Strae short, for the reviewer (C4 part 3 in docs/phase-1.md). The script's own words
-- leave out what the video adds, such as the city and the switch's lines.

alter table public.strae_shorts add column shown_words text[];
comment on column public.strae_shorts.shown_words is
  'Every word the finished video shows, in order. Null when they were not saved, which is true of shorts sent before this column. An empty list means the video has none.';

-- The same as in 20261231010000_review_clips.sql, except for where words come from.
create or replace function public.get_review_queue(person uuid, skip integer default 0) returns jsonb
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
            -- Null when none were saved, so nobody takes an empty list for a video without words.
            'words', t.shown_words,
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
