-- Booking links (B14, PRD section 6.10): which tour or ticket belongs to which place, and who opened one.
--
-- It all sits in a schema of its own that nothing can read, not even our own server. The only way in is
-- the functions below, so the feed, search and the planner can't learn that a place can be booked
-- (PRD rule 1 and section 9).

create schema finance;
revoke all on schema finance from public;
comment on schema finance is 'Money and bookings. Nobody is given access, so ranking and the planner can''t read it.';

-- ---------- Tables ----------

create table finance.booking_options (
  id uuid primary key default gen_random_uuid(),
  place_id uuid not null references public.places on delete cascade,
  partner text not null check (partner in ('viator', 'getyourguide')),
  product_id text not null check (product_id <> ''),
  title text not null,
  url text not null,
  tracked_url text,
  price_amount numeric(10, 2) check (price_amount >= 0),
  price_currency text check (price_currency ~ '^[A-Z]{3}$'),
  price_checked_at timestamptz,
  status text not null default 'suggested' check (status in ('suggested', 'approved', 'rejected')),
  checked_by uuid references public.users on delete set null,
  checked_at timestamptz,
  is_available boolean not null default true,
  created_at timestamptz not null default now(),
  unique (place_id, partner, product_id),
  check ((status = 'suggested') = (checked_at is null)),
  check (num_nulls(price_amount, price_currency, price_checked_at) in (0, 3)),
  -- Only the partner's own site. An ordinary link has nothing after a "?", so it can't earn by mistake.
  constraint the_partners_own_page check (
    url ~ case partner when 'viator' then '^https://www\.viator\.com/[^?#\s]+$' else '^https://www\.getyourguide\.com/[^?#\s]+$' end
    and (tracked_url is null or tracked_url ~
      case partner when 'viator' then '^https://www\.viator\.com/[^#\s]+$' else '^https://www\.getyourguide\.com/[^#\s]+$' end))
);
alter table finance.booking_options enable row level security;
comment on table finance.booking_options is 'A partner''s tour or ticket for a place. Our code suggests it, and it shows only once a person approved it.';
comment on column finance.booking_options.title is 'The partner''s name for it, for the person who checks. The app never shows it.';
comment on column finance.booking_options.url is 'The ordinary link, which earns nothing.';
comment on column finance.booking_options.is_available is 'Off while the partner doesn''t sell it.';
-- A place shows at most one link from each partner.
create unique index booking_options_one_approved on finance.booking_options (place_id, partner) where status = 'approved';
create index on finance.booking_options (checked_by);

create table finance.booking_clicks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users on delete cascade,
  option_id uuid references finance.booking_options on delete set null,
  place_id uuid references public.places on delete set null,
  trip_item_id uuid references public.trip_items on delete set null,
  partner text not null,
  was_tracked boolean not null,
  created_at timestamptz not null default now()
);
alter table finance.booking_clicks enable row level security;
comment on table finance.booking_clicks is 'Who opened a booking link, from which stop or place. Only for counting, never for ranking.';
create index on finance.booking_clicks (user_id);
create index on finance.booking_clicks (option_id);
create index on finance.booking_clicks (place_id);
create index on finance.booking_clicks (trip_item_id);

revoke all on all tables in schema finance from public, anon, authenticated, service_role;

-- ---------- Who gets what ----------

-- The two switches, in config. Without them every link is off, and every link is an ordinary one.
create function finance.links_are_on() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select c.value = 'true'::jsonb from public.config as c where c.key = 'booking_links'), false);
$$;
create function finance.is_tracked(partner text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select c.value ? is_tracked.partner from public.config as c where c.key = 'booking_tracked_partners'), false);
$$;

-- What this person may open: nothing under 18, on a trip they aren't on, or before the plan is final.
create function finance.spots(person uuid, trip_id uuid, place_id uuid) returns table (spot_id uuid, place_id uuid)
language sql stable security definer set search_path = '' as $$
  select s.spot_id, s.place_id
  from (
    select i.id as spot_id, i.place_id
      from public.trip_items as i
      join public.trips as t on t.id = i.trip_id and t.plan_checked_at is not null
      join public.trip_members as m on m.trip_id = t.id and m.user_id = person
      where i.trip_id = spots.trip_id
    union all
    select p.id, p.id from public.places as p where p.id = spots.place_id) as s
  join public.places as p on p.id = s.place_id and not p.is_closed
  where finance.links_are_on()
    and exists (select 1 from public.users as u where u.id = person and u.birth_date <= current_date - interval '18 years');
$$;

create function public.get_booking_links(person uuid, trip_id uuid default null, place_id uuid default null)
returns table (spot_id uuid, link_id uuid, partner text, url text, price_amount numeric, price_currency text, price_checked_on date, is_tracked boolean)
language sql stable security definer set search_path = '' as $$
  select s.spot_id, o.id, o.partner,
    case when earns.yes then o.tracked_url else o.url end,
    case when fresh.yes then o.price_amount end,
    case when fresh.yes then o.price_currency end,
    case when fresh.yes then (o.price_checked_at at time zone 'utc')::date end,
    earns.yes
  from finance.spots(person, get_booking_links.trip_id, get_booking_links.place_id) as s
  join finance.booking_options as o on o.place_id = s.place_id and o.status = 'approved' and o.is_available
  cross join lateral (select o.tracked_url is not null and finance.is_tracked(o.partner) as yes) as earns
  -- Viator's rules for our kind of account let a price be kept for an hour. An older one isn't shown.
  cross join lateral (select coalesce(o.price_checked_at > now() - make_interval(hours =>
    coalesce((select (c.value #>> '{}')::integer from public.config as c where c.key = 'booking_price_hours'), 1)), false) as yes) as fresh
  order by s.spot_id, o.partner = 'viator' desc;
$$;
comment on function public.get_booking_links is
  'The checked links for a trip''s stops or for one place. Nothing for someone under 18, with no word of why. Only for the booking-links function: ranking and the planner must never call it.';

create function public.save_booking_tap(person uuid, link_id uuid, trip_item_id uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  option finance.booking_options;
  trip uuid;
begin
  select * into option from finance.booking_options as o where o.id = save_booking_tap.link_id and o.status = 'approved';
  if trip_item_id is not null then
    select i.trip_id into trip from public.trip_items as i where i.id = save_booking_tap.trip_item_id;
  end if;
  if option.id is null or not exists (
      select 1 from finance.spots(person, trip, case when save_booking_tap.trip_item_id is null then option.place_id end) as s
      where s.place_id = option.place_id and s.spot_id = coalesce(save_booking_tap.trip_item_id, option.place_id)) then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  insert into finance.booking_clicks (user_id, option_id, place_id, trip_item_id, partner, was_tracked)
    values (person, option.id, option.place_id, save_booking_tap.trip_item_id, option.partner,
      option.tracked_url is not null and finance.is_tracked(option.partner));
end $$;
comment on function public.save_booking_tap is 'Saves that someone opened a link they may have. Only for the booking-links function.';

revoke execute on all functions in schema finance from public;
revoke execute on function public.get_booking_links, public.save_booking_tap from public, anon, authenticated;
grant execute on function public.get_booking_links, public.save_booking_tap to service_role;

-- ---------- Your data ----------

-- As before, and now with the booking links someone opened.
create or replace function public.export_my_data() returns jsonb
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
    'booking_links_opened', (select coalesce(jsonb_agg(jsonb_build_object('place', p.name, 'partner', k.partner, 'could_earn_a_commission', k.was_tracked, 'at', k.created_at) order by k.created_at), '[]')
      from finance.booking_clicks as k left join public.places as p on p.id = k.place_id where k.user_id = me),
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
