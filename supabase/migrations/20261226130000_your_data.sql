-- Your data and the report queue (B9 in docs/phase-1.md, PRD R26 and R36). Deleting an account waits
-- for the part that removes clip files from the video host (C3).

create function public.export_my_data() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if not exists (select 1 from public.users where id = me) then
    raise exception 'signed out' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'made_at', now(),
    'not_included', 'Your photos, the exact dates of past trips and your home are not on our servers.',
    'account', (select to_jsonb(u) from public.users as u where u.id = me),
    'sign_in', (select jsonb_build_object('email', a.email, 'phone', a.phone) from auth.users as a where a.id = me),
    'accepted_documents', (select coalesce(jsonb_agg(to_jsonb(c) - 'user_id' order by c.accepted_at), '[]') from public.consents as c where c.user_id = me),
    'strikes', (select coalesce(jsonb_agg(to_jsonb(s) - 'user_id' order by s.created_at), '[]') from public.strikes as s where s.user_id = me),
    'creator', (select to_jsonb(c) - 'user_id' from public.creators as c where c.user_id = me),
    'taste', (select to_jsonb(t) - 'user_id' from public.taste_profiles as t where t.user_id = me),
    'friends', (select coalesce(jsonb_agg(jsonb_build_object('username', u.username, 'status', f.status, 'asked_by_me', f.requester_id = me, 'since', coalesce(f.accepted_at, f.created_at)) order by f.created_at), '[]')
      from public.friendships as f join public.users as u on u.id = case when f.requester_id = me then f.addressee_id else f.requester_id end
      where me in (f.requester_id, f.addressee_id)),
    'following', (select coalesce(jsonb_agg(jsonb_build_object('username', u.username, 'since', f.created_at) order by f.created_at), '[]')
      from public.follows as f join public.users as u on u.id = f.creator_id where f.user_id = me),
    'blocked', (select coalesce(jsonb_agg(jsonb_build_object('username', u.username, 'since', b.created_at) order by b.created_at), '[]')
      from public.blocks as b join public.users as u on u.id = b.blocked_id where b.blocker_id = me),
    'hidden_from_boards', (select coalesce(jsonb_agg(jsonb_build_object('username', u.username, 'since', h.created_at) order by h.created_at), '[]')
      from public.board_hides as h join public.users as u on u.id = h.hidden_id where h.user_id = me),
    'past_trips', (select coalesce(jsonb_agg(to_jsonb(p) - 'user_id' order by p.created_at), '[]') from public.past_trips as p where p.user_id = me),
    'visits', (select coalesce(jsonb_agg(to_jsonb(v) - 'user_id' || jsonb_build_object('city', c.name, 'country', c.country) order by v.created_at, v.position), '[]')
      from public.visits as v join public.cities as c on c.id = v.city_id where v.user_id = me),
    'rankings', (select coalesce(jsonb_agg(to_jsonb(r) - 'user_id' || jsonb_build_object('city', c.name) order by r.kind, r.position), '[]')
      from public.rankings as r left join public.cities as c on c.id = r.city_id where r.user_id = me),
    'comparisons', (select coalesce(jsonb_agg(to_jsonb(c) - 'user_id' order by c.created_at), '[]') from public.comparisons as c where c.user_id = me),
    'want_to_go', (select coalesce(jsonb_agg(to_jsonb(w) - 'user_id' - 'friend_id' || jsonb_build_object('city', c.name, 'place', p.name) order by w.created_at), '[]')
      from public.want_to as w left join public.cities as c on c.id = w.city_id left join public.places as p on p.id = w.place_id where w.user_id = me),
    'story_cards', (select coalesce(jsonb_agg(to_jsonb(s) - 'user_id' order by s.made_at), '[]') from public.story_cards as s where s.user_id = me),
    'trips', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'city', c.name, 'starts_on', t.starts_on, 'ends_on', t.ends_on,
        'i_own_it', t.owner_id = me, 'joined_at', m.joined_at, 'is_contributor', m.is_contributor,
        'vote_notifications', m.vote_notifications, 'keep_offline', m.keep_offline) order by m.joined_at), '[]')
      from public.trip_members as m join public.trips as t on t.id = m.trip_id join public.cities as c on c.id = t.city_id where m.user_id = me),
    'invites_made', (select coalesce(jsonb_agg(jsonb_build_object('trip_id', i.trip_id, 'expires_at', i.expires_at) order by i.expires_at), '[]')
      from public.trip_invites as i where i.created_by = me),
    'places_added', (select coalesce(jsonb_agg(jsonb_build_object('trip_id', i.trip_id, 'place', p.name, 'at', i.created_at) order by i.created_at), '[]')
      from public.trip_ideas as i join public.places as p on p.id = i.place_id where i.added_by = me),
    'votes_opened', (select coalesce(jsonb_agg(jsonb_build_object('trip_id', v.trip_id, 'kind', v.kind, 'place', p.name, 'at', v.opened_at, 'result', v.result) order by v.opened_at), '[]')
      from public.trip_polls as v join public.places as p on p.id = v.place_id where v.proposed_by = me),
    'votes_cast', (select coalesce(jsonb_agg(to_jsonb(v) - 'user_id' order by v.cast_at), '[]') from public.poll_votes as v where v.user_id = me),
    'plans_requested', (select coalesce(jsonb_agg(jsonb_build_object('trip_id', r.trip_id, 'sent_to_the_ai', r.brief, 'at', r.created_at) order by r.created_at), '[]')
      from public.plan_runs as r where r.requested_by = me),
    'messages', (select coalesce(jsonb_agg(jsonb_build_object('trip_id', c.trip_id, 'kind', c.kind, 'text', c.body, 'clip_id', c.clip_id, 'at', c.created_at) order by c.created_at), '[]')
      from public.chat_messages as c where c.sender_id = me),
    'clips', (select coalesce(jsonb_agg(to_jsonb(c) - 'uploader_id' - 'reviewed_by' order by c.created_at), '[]') from public.clips as c where c.uploader_id = me),
    'licenses', (select coalesce(jsonb_agg(to_jsonb(l) - 'user_id'), '[]') from public.licenses as l where l.user_id = me),
    'clip_activity', (select coalesce(jsonb_agg(to_jsonb(i) - 'user_id' order by i.updated_at), '[]') from public.interactions as i where i.user_id = me),
    'wrong_place_flags', (select coalesce(jsonb_agg(to_jsonb(f) - 'user_id' order by f.created_at), '[]') from public.clip_place_flags as f where f.user_id = me),
    'reports_sent', (select coalesce(jsonb_agg(jsonb_build_object('reason', r.reason, 'note', r.note, 'at', r.created_at, 'handled_at', r.handled_at) order by r.created_at), '[]')
      from public.reports as r where r.reporter_id = me),
    -- Without the words, which can hold someone else's name.
    'notifications', (select coalesce(jsonb_agg(jsonb_build_object('kind', n.kind, 'at', n.created_at, 'read_at', n.read_at) order by n.created_at), '[]')
      from public.notifications as n where n.user_id = me),
    'notification_settings', (select to_jsonb(s) - 'user_id' from public.notification_settings as s where s.user_id = me),
    'phones_notified', (select count(*) from public.push_tokens as t where t.user_id = me),
    'contacts_looked_up', (select coalesce(jsonb_agg(to_jsonb(l) - 'user_id'), '[]') from public.contact_lookups as l where l.user_id = me));
end $$;
comment on function public.export_my_data is
  'Download a copy: everything we hold about the person asking. Other people appear only by username.';
revoke execute on function public.export_my_data from public, anon;
grant execute on function public.export_my_data to authenticated;

-- ---------- Reports, for the three of us only ----------

create view private.report_queue with (security_invoker = true) as
  select r.id, r.created_at, r.reason, r.note,
         case when r.clip_id is not null then 'clip' when r.message_id is not null then 'message'
              when r.person_id is not null then 'person' else 'gone' end as about,
         r.clip_id, c.caption, c.status as clip_status, r.message_id, m.body as message,
         coalesce(r.person_id, m.sender_id, c.uploader_id) as person_id,
         (select count(*) from public.reports as same
           where same.handled_at is null and (same.clip_id = r.clip_id or same.message_id = r.message_id or same.person_id = r.person_id)) as open_reports,
         (select count(*) from public.strikes as s
           where s.user_id = coalesce(r.person_id, m.sender_id, c.uploader_id) and not s.is_warning) as strikes_so_far
  from public.reports as r
  left join public.clips as c on c.id = r.clip_id
  left join public.chat_messages as m on m.id = r.message_id
  where r.handled_at is null
  order by r.created_at;
comment on view private.report_queue is 'Open reports, oldest first. Only our own server and dashboard can read it.';
revoke all on private.report_queue from public, anon, authenticated;
grant select on private.report_queue to service_role;

create function private.handle_report(report_id uuid, outcome text, take_down boolean default false, strike text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  report public.reports;
  person uuid;
begin
  select * into report from public.reports as r where r.id = handle_report.report_id and r.handled_at is null for update;
  if not found then
    raise exception 'not an open report' using errcode = 'P0002';
  end if;
  if coalesce(btrim(outcome), '') = '' or (strike is not null and strike not in ('strike', 'warning')) then
    raise exception 'say what was decided' using errcode = '22023';
  end if;
  if take_down and report.clip_id is null then
    raise exception 'only a clip can be taken down' using errcode = '22023';
  end if;
  if strike is not null then
    person := coalesce(report.person_id, (select c.uploader_id from public.clips as c where c.id = report.clip_id),
      (select m.sender_id from public.chat_messages as m where m.id = report.message_id));
    if person is null then
      raise exception 'there is nobody to give it to' using errcode = '22023';
    end if;
    insert into public.strikes (user_id, clip_id, reason, is_warning) values (person, report.clip_id, outcome, strike = 'warning');
  end if;
  if take_down then
    update public.clips set status = 'removed', status_reason = outcome where id = report.clip_id;
  end if;
  -- Everyone who reported the same thing gets the same answer.
  update public.reports as r set handled_at = now(), outcome = handle_report.outcome
    where r.handled_at is null
      and (r.id = report.id or r.clip_id = report.clip_id or r.message_id = report.message_id or r.person_id = report.person_id);
end $$;
comment on function private.handle_report is
  'Closes a report and every other open one about the same thing. The person sees "outcome" as the reason for a takedown or strike. "strike" is strike, warning or empty.';
revoke execute on function private.handle_report from public, anon, authenticated;
grant execute on function private.handle_report to service_role;
