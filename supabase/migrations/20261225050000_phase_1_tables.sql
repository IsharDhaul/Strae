-- Every Phase 1 table (F2 in docs/phase-1.md, PRD section 13), with who can read and change each
-- row. docs/tables.md lists the tables in plain words.
--
-- How access works here:
--   * The app starts with no access to anything. Each table then grants exactly what it needs, by
--     column where some fields are the server's alone, and row-level security picks the rows.
--   * What friends may see goes through the shared_ views, which leave out the private columns.
--   * Anything with a rule our code must check first (stops, votes, invites, scores) is written
--     only by the server.
--   * Helpers that must look past row-level security live in the private schema, which the API
--     does not serve.

create extension if not exists postgis with schema extensions;
create extension if not exists vector with schema extensions;

-- Supabase opens new tables to the app by default. Here a forgotten grant should mean no access.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;

create schema private;
grant usage on schema private to authenticated, service_role;

-- ---------- Fixed lists. The words match src/lib/shapes.ts ----------

create type visibility as enum ('only-me', 'friends', 'everyone');
create type travels_for as enum ('food', 'culture', 'nightlife', 'budget', 'slow', 'overland');
create type travels_with as enum ('alone', 'friends', 'partner');
create type pace as enum ('relaxed', 'balanced', 'packed');
create type sign_up_method as enum ('apple', 'google', 'phone', 'email');
create type onboarding_step as enum ('name', 'home', 'travels-for', 'with-and-pace', 'past-trips', 'visibility', 'done');
create type upload_tier as enum ('viewer', 'uploader', 'creator');
create type consent_document as enum ('terms', 'privacy-policy', 'community-rules', 'upload-terms', 'ai-planning');
create type friendship_status as enum ('requested', 'accepted');
create type place_kind as enum
  ('food', 'cafe', 'nightlife', 'sight', 'worship', 'culture', 'show', 'outdoors', 'fun', 'shopping');
create type clip_source as enum ('strae-short', 'user-upload', 'creator-upload');
create type clip_status as enum ('uploading', 'processing', 'in-review', 'team-only', 'live', 'rejected', 'removed');
create type license_kind as enum ('upload', 'creator', 'stock', 'own-footage');
create type transport_mode as enum ('walk', 'transit', 'train', 'bus', 'car', 'boat', 'plane');
create type poll_kind as enum ('add', 'remove', 'swap');
create type poll_status as enum ('open', 'passed', 'failed');
create type poll_result as enum ('placed', 'kept-as-idea', 'no-room', 'removed', 'left-as-is');
create type poll_answer as enum ('yes', 'no');
create type chat_item_kind as enum ('message', 'clip', 'vote', 'suggestion', 'joined');
create type plan_trigger as enum ('new', 'edit');
create type past_trip_source as enum ('photos', 'by-hand', 'strae');
create type visit_source as enum ('photos', 'by-hand', 'strae', 'app-open');
create type reaction as enum ('loved', 'fine', 'not-for-me');
create type rank_kind as enum ('country', 'city', 'trip');
create type want_to_reason as enum ('clip', 'search', 'friend');
create type card_style as enum ('boarding-pass', 'receipt', 'route');
create type card_number as enum ('days', 'cities', 'photos');
create type notification_kind as enum ('vote', 'plan-change', 'message', 'friend-request', 'board', 'suggestion');
create type report_reason as enum
  ('wrong-place', 'impersonation', 'scam', 'unsafe', 'nudity', 'harassment', 'filmed-without-consent', 'copyright', 'other');

-- ---------- Cities ----------

create table cities (
  id integer primary key,
  name text not null,
  country_code text not null check (country_code ~ '^[A-Z]{2}$'),
  country text not null,
  region text,
  latitude double precision not null,
  longitude double precision not null,
  photo_url text,
  photo_credit text,
  check (photo_url is null or photo_credit is not null)
);
comment on table cities is 'The same list the app carries in src/lib/cities. The ID is from GeoNames.';

-- ---------- People ----------

create table users (
  id uuid primary key references auth.users on delete cascade,
  name text check (char_length(name) between 1 and 50),
  username text unique check (username ~ '^[a-z0-9_.]{3,30}$'),
  photo_path text,
  birth_date date not null,
  sign_up_method sign_up_method not null,
  onboarding_step onboarding_step not null default 'name',
  phone_verified_at timestamptz,
  upload_tier upload_tier not null default 'viewer',
  visibility visibility not null default 'only-me',
  travels_for travels_for[] not null default '{}' check (cardinality(travels_for) <= 3),
  travels_with travels_with,
  pace pace,
  daily_budget_amount numeric(10, 2) check (daily_budget_amount > 0),
  daily_budget_currency text check (daily_budget_currency ~ '^[A-Z]{3}$'),
  allows_ai_planning boolean,
  created_at timestamptz not null default now(),
  check ((daily_budget_amount is null) = (daily_budget_currency is null))
);
comment on table users is
  'Only the person can read their row. Everyone else reads the people view. Home is never stored (PRD rule 20); the phone number stays in auth.users.';
comment on column users.allows_ai_planning is 'Null until asked. The proof of a yes is in consents.';

create table taste_profiles (
  user_id uuid primary key references users on delete cascade,
  embedding extensions.vector(768) not null,
  updated_at timestamptz not null default now()
);

create table consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users on delete cascade,
  document consent_document not null,
  version text not null,
  accepted_at timestamptz not null default now(),
  withdrawn_at timestamptz
);
create index on consents (user_id);

create table strikes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users on delete cascade,
  clip_id uuid,
  reason text not null,
  is_warning boolean not null default false,
  created_at timestamptz not null default now()
);
create index on strikes (user_id);

create table creators (
  user_id uuid primary key references users on delete cascade,
  signed_at timestamptz not null default now(),
  city_id integer references cities,
  bio text check (char_length(bio) <= 300)
);
comment on table creators is 'One row turns on the Creator badge.';

create table friendships (
  requester_id uuid not null references users on delete cascade,
  addressee_id uuid not null references users on delete cascade,
  status friendship_status not null default 'requested',
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  primary key (requester_id, addressee_id),
  check (requester_id <> addressee_id)
);
create unique index friendships_one_per_pair
  on friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
create index on friendships (addressee_id);

create table follows (
  user_id uuid not null references users on delete cascade,
  creator_id uuid not null references users on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, creator_id),
  check (user_id <> creator_id)
);
create index on follows (creator_id);

create table blocks (
  blocker_id uuid not null references users on delete cascade,
  blocked_id uuid not null references users on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index on blocks (blocked_id);

create table board_hides (
  user_id uuid not null references users on delete cascade,
  hidden_id uuid not null references users on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, hidden_id)
);
comment on table board_hides is 'Friends someone has chosen not to see on their own boards.';
create index on board_hides (hidden_id);

-- ---------- Places ----------

create table places (
  id uuid primary key default gen_random_uuid(),
  overture_id text unique,
  foursquare_id text,
  area_id text,
  city_id integer not null references cities,
  name text not null,
  kind place_kind not null,
  category text,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  location extensions.geography(point, 4326) not null
    generated always as (extensions.st_point(longitude, latitude)::extensions.geography) stored,
  description text,
  neighborhood text,
  address text,
  website text,
  photo_url text,
  photo_credit text,
  hours jsonb,
  hours_source text,
  hours_checked_on date,
  cost_amount numeric(10, 2) check (cost_amount >= 0),
  cost_currency text check (cost_currency ~ '^[A-Z]{3}$'),
  cost_checked_on date,
  confidence real,
  sources text[] not null default '{}',
  source_updated_at timestamptz,
  is_closed boolean not null default false,
  created_at timestamptz not null default now(),
  check (num_nulls(cost_amount, cost_currency, cost_checked_on) in (0, 3)),
  check (num_nulls(hours, hours_source, hours_checked_on) in (0, 3)),
  check (photo_url is null or photo_credit is not null)
);
comment on column places.source_updated_at is 'When a source last changed its record. It does not mean anyone checked the place.';
comment on column places.sources is 'The datasets we must credit.';
comment on column places.is_closed is 'Closed places stay, because old trips point to them.';
create index on places (city_id);
create index on places using gist (location);

create table place_signals (
  place_id uuid primary key references places on delete cascade,
  embedding extensions.vector(768),
  quality_score real,
  updated_at timestamptz not null default now()
);

create table travel_times (
  from_place_id uuid not null references places on delete cascade,
  to_place_id uuid not null references places on delete cascade,
  mode transport_mode not null,
  minutes integer not null check (minutes >= 0),
  meters integer check (meters >= 0),
  is_estimate boolean not null default false,
  checked_at timestamptz not null default now(),
  primary key (from_place_id, to_place_id, mode)
);
create index on travel_times (to_place_id);

-- ---------- Clips ----------

create table clips (
  id uuid primary key default gen_random_uuid(),
  source clip_source not null,
  uploader_id uuid references users on delete cascade,
  status clip_status not null default 'uploading',
  status_reason text,
  caption text not null default '' check (char_length(caption) <= 150),
  city_id integer references cities,
  duration_seconds real check (duration_seconds > 0),
  video_upload_id text unique,
  video_asset_id text unique,
  video_playback_id text unique,
  cover_second real check (cover_second >= 0),
  shows_nightlife boolean,
  confirmed_ownership_at timestamptz,
  reviewed_at timestamptz,
  reviewed_by uuid references users on delete set null,
  like_count integer not null default 0 check (like_count >= 0),
  created_at timestamptz not null default now(),
  published_at timestamptz,
  check ((source = 'strae-short') = (uploader_id is null)),
  constraint live_clips_are_complete check (
    status <> 'live'
    or num_nulls(reviewed_at, city_id, duration_seconds, video_playback_id, shows_nightlife) = 0)
);
comment on column clips.shows_nightlife is 'Set by tagging. Under 18 never receives a clip where this is true (PRD rule 14).';
comment on column clips.reviewed_at is 'When a person approved it. In Phase 1 every clip needs this, whoever posted it.';
create index on clips (uploader_id);
create index on clips (city_id);
create index on clips (reviewed_by);
create index on clips (published_at desc) where status = 'live';

alter table strikes add foreign key (clip_id) references clips on delete set null;
create index on strikes (clip_id);

create table clip_signals (
  clip_id uuid primary key references clips on delete cascade,
  embedding extensions.vector(768),
  tags jsonb not null default '{}',
  is_travel boolean,
  quality_score real,
  updated_at timestamptz not null default now()
);

create table clip_places (
  clip_id uuid not null references clips on delete cascade,
  place_id uuid not null references places,
  at_second real not null default 0 check (at_second >= 0),
  confidence real,
  is_confirmed boolean not null default false,
  primary key (clip_id, place_id)
);
create index on clip_places (place_id);

create table clip_place_flags (
  clip_id uuid not null,
  place_id uuid not null,
  user_id uuid not null references users on delete cascade,
  created_at timestamptz not null default now(),
  primary key (clip_id, place_id, user_id),
  foreign key (clip_id, place_id) references clip_places on delete cascade
);
create index on clip_place_flags (user_id);

create table licenses (
  id uuid primary key default gen_random_uuid(),
  kind license_kind not null,
  clip_id uuid references clips on delete set null,
  user_id uuid references users on delete set null,
  licensee_email text,
  terms_version text not null,
  proof_method text not null,
  accepted_at timestamptz not null default now(),
  revoked_at timestamptz
);
comment on table licenses is
  'A creator license has no clip and covers everything that creator uploads. Rows outlive the clip and the account, as proof.';
create index on licenses (clip_id);
create index on licenses (user_id);

create table strae_shorts (
  clip_id uuid primary key references clips on delete cascade,
  shot_list jsonb not null,
  facts jsonb not null default '[]',
  footage jsonb not null,
  voice_id text,
  music_track_id text,
  music_credit text,
  created_at timestamptz not null default now()
);
comment on column strae_shorts.footage is 'Each stock clip''s ID, author and link, for the credits sheet.';

create table interactions (
  user_id uuid not null references users on delete cascade,
  clip_id uuid not null references clips on delete cascade,
  liked_at timestamptz,
  shared_at timestamptz,
  not_interested_at timestamptz,
  seconds_watched real not null default 0 check (seconds_watched >= 0),
  times_watched integer not null default 0 check (times_watched >= 0),
  times_finished integer not null default 0 check (times_finished >= 0),
  times_skipped integer not null default 0 check (times_skipped >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, clip_id)
);
create index on interactions (clip_id);

create table search_misses (
  query text primary key,
  times integer not null default 1,
  last_at timestamptz not null default now()
);
comment on table search_misses is 'Searches that found nothing, for the shorts topic picker. Never who searched.';

-- ---------- Trips ----------

create table trips (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references users on delete set null,
  name text not null check (char_length(name) between 1 and 80),
  city_id integer not null references cities,
  starts_on date,
  ends_on date,
  starts_from_city_id integer references cities,
  strae_may_suggest boolean not null default true,
  daily_budget_amount numeric(10, 2) check (daily_budget_amount > 0),
  daily_budget_currency text check (daily_budget_currency ~ '^[A-Z]{3}$'),
  plan_checked_at timestamptz,
  created_at timestamptz not null default now(),
  check ((daily_budget_amount is null) = (daily_budget_currency is null)),
  check ((starts_on is null) = (ends_on is null)),
  check (ends_on >= starts_on)
);
comment on column trips.starts_from_city_id is 'Null means Home, which is only a word here (PRD rule 20).';
comment on column trips.daily_budget_amount is
  'Per person, and the same for the whole group. The one on users is private and only fills this in to begin with.';
comment on column trips.plan_checked_at is 'When our validator last passed the plan. Null means there is no plan to show (PRD rule 11).';
create index on trips (owner_id);
create index on trips (city_id);
create index on trips (starts_from_city_id);

create table trip_members (
  trip_id uuid not null references trips on delete cascade,
  user_id uuid not null references users on delete cascade,
  joined_at timestamptz not null default now(),
  is_contributor boolean not null default false,
  vote_notifications boolean not null default true,
  keep_offline boolean not null default true,
  primary key (trip_id, user_id)
);
comment on column trip_members.is_contributor is
  'Chosen by the owner to help run the trip: can change its dates and budget, but not delete it, hand it over or remove people.';
create index on trip_members (user_id);

create table trip_invites (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references trips on delete cascade,
  created_by uuid references users on delete set null,
  token_hash text not null unique,
  expires_at timestamptz not null default now() + interval '7 days'
);
create index on trip_invites (trip_id);
create index on trip_invites (created_by);

create table trip_polls (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references trips on delete cascade,
  place_id uuid not null references places,
  kind poll_kind not null,
  trip_item_id uuid,
  replaces_place_id uuid references places,
  clip_id uuid references clips on delete set null,
  proposed_by uuid references users on delete set null,
  is_from_strae boolean not null default false,
  status poll_status not null default 'open',
  result poll_result,
  result_day date,
  result_starts_at time,
  opened_at timestamptz not null default now(),
  closes_at timestamptz not null default now() + interval '48 hours',
  closed_at timestamptz,
  check ((status = 'open') = (closed_at is null)),
  check (kind <> 'swap' or replaces_place_id is not null)
);
comment on column trip_polls.trip_item_id is 'The stop a remove or swap vote is about.';
comment on column trip_polls.proposed_by is 'Null with is_from_strae off means someone who has deleted their account.';
create unique index trip_polls_one_open_per_place on trip_polls (trip_id, place_id) where status = 'open';
create index on trip_polls (trip_id);
create index on trip_polls (place_id);
create index on trip_polls (closes_at) where status = 'open';

create table poll_votes (
  poll_id uuid not null references trip_polls on delete cascade,
  user_id uuid not null references users on delete cascade,
  answer poll_answer not null,
  cast_at timestamptz not null default now(),
  primary key (poll_id, user_id)
);
create index on poll_votes (user_id);

create table trip_items (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references trips on delete cascade,
  place_id uuid not null references places,
  day date not null,
  starts_at time not null,
  ends_at time not null,
  travel_mode transport_mode,
  travel_minutes integer check (travel_minutes >= 0),
  travel_meters integer check (travel_meters >= 0),
  travel_line text,
  cost_amount numeric(10, 2) check (cost_amount >= 0),
  cost_currency text check (cost_currency ~ '^[A-Z]{3}$'),
  cost_checked_on date,
  reason text not null,
  clip_id uuid references clips on delete set null,
  poll_id uuid references trip_polls on delete set null,
  created_at timestamptz not null default now(),
  unique (trip_id, place_id),
  check ((travel_mode is null) = (travel_minutes is null)),
  check (num_nulls(cost_amount, cost_currency, cost_checked_on) in (0, 3))
);
comment on column trip_items.travel_line is 'The way there from the stop before, as an encoded polyline for the map.';
comment on table trip_items is 'The stops of a plan. An end time before the start time means after midnight.';
create index on trip_items (trip_id, day, starts_at);
create index on trip_items (place_id);
create index on trip_items (clip_id);
create index on trip_items (poll_id);

alter table trip_polls add foreign key (trip_item_id) references trip_items on delete set null;
create index on trip_polls (trip_item_id);

create table trip_ideas (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references trips on delete cascade,
  place_id uuid not null references places,
  clip_id uuid references clips on delete set null,
  added_by uuid references users on delete set null,
  is_from_strae boolean not null default false,
  created_at timestamptz not null default now(),
  unique (trip_id, place_id)
);
comment on table trip_ideas is 'Places on a trip that have no day yet.';
create index on trip_ideas (place_id);

create table trip_legs (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references trips on delete cascade,
  position smallint not null,
  mode transport_mode not null,
  from_city_id integer references cities,
  to_city_id integer references cities,
  day date not null,
  departs_at time not null,
  arrives_at time not null,
  service_name text,
  from_stop text,
  to_stop text,
  stop_count smallint check (stop_count >= 0),
  distance_meters integer check (distance_meters >= 0),
  line text,
  fare_amount numeric(10, 2) check (fare_amount >= 0),
  fare_currency text check (fare_currency ~ '^[A-Z]{3}$'),
  fare_checked_on date,
  unique (trip_id, position),
  check (num_nulls(fare_amount, fare_currency, fare_checked_on) in (0, 3))
);
comment on table trip_legs is
  'The journeys the reveal travels, such as the train in or a boat across the city. A null city means Home.';
comment on column trip_legs.line is 'The route on the map, as an encoded polyline.';

create table chat_messages (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references trips on delete cascade,
  sender_id uuid references users on delete set null,
  kind chat_item_kind not null,
  body text check (char_length(body) between 1 and 2000),
  clip_id uuid references clips on delete set null,
  poll_id uuid references trip_polls on delete cascade,
  day date,
  created_at timestamptz not null default now(),
  check (kind <> 'message' or body is not null),
  check (kind <> 'vote' or poll_id is not null),
  check (kind <> 'suggestion' or num_nulls(body, day) = 0)
);
comment on column chat_messages.id is 'Made by the phone, so sending again after a lost connection cannot post twice.';
create index on chat_messages (trip_id, created_at desc);
create index on chat_messages (sender_id);
create index on chat_messages (poll_id);

create table suggestion_places (
  message_id uuid not null references chat_messages on delete cascade,
  place_id uuid not null references places,
  poll_id uuid references trip_polls on delete set null,
  primary key (message_id, place_id)
);
comment on column suggestion_places.poll_id is 'The vote this place was put to, if it was.';
create index on suggestion_places (place_id);
create index on suggestion_places (poll_id);

create table plan_runs (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid references trips on delete cascade,
  requested_by uuid references users on delete set null,
  trigger plan_trigger not null,
  brief jsonb not null,
  pool_size integer,
  model text,
  prompt_version text,
  tool_calls integer,
  validation_errors jsonb not null default '[]',
  retries integer not null default 0,
  used_fallback boolean not null default false,
  latency_ms integer,
  cost_usd numeric(10, 6),
  created_at timestamptz not null default now()
);
comment on column plan_runs.brief is 'What was sent to the model. Never names, emails, phone numbers or home (PRD rule 17).';
create index on plan_runs (trip_id);
create index on plan_runs (requested_by, created_at);

-- ---------- Past trips, rankings and Want to go ----------

create table past_trips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  added_from past_trip_source not null,
  trip_id uuid references trips on delete set null,
  month text check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  starts_on date,
  ends_on date,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  -- PRD rule 16: exact dates are kept only for a trip planned in Strae.
  check (added_from = 'strae' or num_nulls(starts_on, ends_on) = 2),
  check (ends_on >= starts_on)
);
create index on past_trips (user_id);
create index on past_trips (trip_id);

create table visits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users on delete cascade,
  past_trip_id uuid,
  city_id integer not null references cities,
  position smallint not null default 1,
  days smallint check (days > 0),
  miles_from_previous integer check (miles_from_previous >= 0),
  travel_mode transport_mode,
  source visit_source not null,
  before_joining boolean not null default true,
  is_over boolean not null,
  created_at timestamptz not null default now(),
  foreign key (past_trip_id, user_id) references past_trips (id, user_id) on delete cascade
);
comment on column visits.travel_mode is 'How they came from the city before. ''plane'' counts as a flight.';
comment on column visits.is_over is 'False while someone may still be there. Friends never see those (PRD rule 15), so it has no default.';
comment on column visits.before_joining is 'On the globe, but not in miles or the Everyone board.';
create index on visits (user_id);
create index on visits (past_trip_id, user_id);
create index on visits (city_id);

create table rankings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users on delete cascade,
  kind rank_kind not null,
  country_code text check (country_code ~ '^[A-Z]{2}$'),
  city_id integer references cities,
  past_trip_id uuid,
  reaction reaction not null,
  position integer not null check (position > 0),
  score numeric(3, 1) not null check (score between 0 and 10),
  updated_at timestamptz not null default now(),
  foreign key (past_trip_id, user_id) references past_trips (id, user_id) on delete cascade,
  unique (user_id, country_code),
  unique (user_id, city_id),
  unique (user_id, past_trip_id),
  -- Checked at the end of a transaction, so a whole list can be renumbered at once.
  unique (user_id, kind, position) deferrable initially deferred,
  check (num_nonnulls(country_code, city_id, past_trip_id) = 1),
  check (case kind when 'country' then country_code is not null
                   when 'city' then city_id is not null
                   else past_trip_id is not null end)
);
create index on rankings (city_id);
create index on rankings (past_trip_id, user_id);

create table comparisons (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users on delete cascade,
  winner_id uuid not null references rankings on delete cascade,
  loser_id uuid not null references rankings on delete cascade,
  is_tie boolean not null default false,
  created_at timestamptz not null default now(),
  check (winner_id <> loser_id)
);
comment on column comparisons.is_tie is '"Too close to call". Then the order of the two means nothing.';
create index on comparisons (user_id);
create index on comparisons (winner_id);
create index on comparisons (loser_id);

create table want_to (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users on delete cascade,
  city_id integer references cities,
  place_id uuid references places,
  reason want_to_reason not null,
  clip_id uuid references clips on delete set null,
  friend_id uuid references users on delete set null,
  created_at timestamptz not null default now(),
  unique (user_id, city_id),
  unique (user_id, place_id),
  check (num_nonnulls(city_id, place_id) = 1)
);
create index on want_to (city_id);
create index on want_to (place_id);

create table story_cards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users on delete cascade,
  past_trip_id uuid not null,
  style card_style not null,
  shows card_number[] not null default '{}',
  shows_starting_city boolean not null default false,
  made_at timestamptz not null default now(),
  foreign key (past_trip_id, user_id) references past_trips (id, user_id) on delete cascade
);
comment on column story_cards.shows_starting_city is 'Only whether it shows, never which city.';
create index on story_cards (user_id);
create index on story_cards (past_trip_id, user_id);

-- ---------- Notifications ----------

create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users on delete cascade,
  kind notification_kind not null,
  body text not null,
  opens jsonb not null,
  actor_id uuid references users on delete cascade,
  trip_id uuid references trips on delete cascade,
  poll_id uuid references trip_polls on delete cascade,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
comment on column notifications.actor_id is 'Who did it, for the photo. Null when it was Strae.';
comment on column notifications.opens is 'A NotificationTarget from src/lib/shapes.ts.';
create index on notifications (user_id, created_at desc);
create index on notifications (trip_id);
create index on notifications (poll_id);
create index on notifications (actor_id);

create table notification_settings (
  user_id uuid primary key references users on delete cascade,
  vote boolean not null default true,
  plan_change boolean not null default false,
  message boolean not null default false,
  friend_request boolean not null default false,
  board boolean not null default false,
  suggestion boolean not null default false
);

create table push_tokens (
  token text primary key,
  user_id uuid not null references users on delete cascade,
  updated_at timestamptz not null default now()
);
comment on table push_tokens is 'Saved by the server, because a phone that changes hands must move to its new person.';
create index on push_tokens (user_id);

-- ---------- Safety and settings ----------

create table reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references users on delete set null,
  clip_id uuid references clips on delete set null,
  person_id uuid references users on delete set null,
  message_id uuid references chat_messages on delete set null,
  reason report_reason not null,
  note text check (char_length(note) <= 1000),
  created_at timestamptz not null default now(),
  handled_at timestamptz,
  outcome text
);
create index on reports (created_at) where handled_at is null;

create table code_requests (
  id uuid primary key default gen_random_uuid(),
  phone_hash text not null,
  device_hash text,
  country_code text,
  cost_usd numeric(10, 6),
  result text,
  created_at timestamptz not null default now()
);
create index on code_requests (phone_hash, created_at);
create index on code_requests (device_hash, created_at);

create table config (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
comment on table config is 'Weights and limits we tune without a release. The values are private, so they never go in this repo.';

-- ---------- Rules the database keeps by itself ----------

create function private.check_age() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.birth_date > current_date - interval '16 years' then
    raise exception 'not eligible';
  end if;
  if new.visibility = 'everyone' and new.birth_date > current_date - interval '18 years' then
    raise exception 'not allowed under 18';
  end if;
  return new;
end $$;
create trigger check_age before insert or update of birth_date, visibility on public.users
  for each row execute function private.check_age();

create function private.add_notification_settings() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notification_settings (user_id) values (new.id);
  return new;
end $$;
create trigger add_notification_settings after insert on public.users
  for each row execute function private.add_notification_settings();

create function private.stamp_accepted() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status = 'accepted' and new.accepted_at is null then
    new.accepted_at := now();
  end if;
  return new;
end $$;
create trigger stamp_accepted before insert or update on public.friendships
  for each row execute function private.stamp_accepted();

create function private.end_ties() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.friendships
    where (requester_id, addressee_id) in ((new.blocker_id, new.blocked_id), (new.blocked_id, new.blocker_id));
  delete from public.follows
    where (user_id, creator_id) in ((new.blocker_id, new.blocked_id), (new.blocked_id, new.blocker_id));
  return new;
end $$;
create trigger end_ties after insert on public.blocks
  for each row execute function private.end_ties();

create function private.has_license(clip uuid, uploader uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.licenses as l
    where l.revoked_at is null
      and (l.clip_id = clip or (l.kind = 'creator' and l.clip_id is null and l.user_id = uploader)));
$$;

create function private.check_license() returns trigger language plpgsql set search_path = '' as $$
begin
  if not private.has_license(new.id, new.uploader_id) then
    raise exception 'a live clip needs an active license';
  end if;
  new.published_at := coalesce(new.published_at, now());
  return new;
end $$;
create trigger check_license before insert or update of status on public.clips
  for each row when (new.status = 'live') execute function private.check_license();

create function private.take_down_unlicensed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.clips as c set status = 'removed', status_reason = 'The license ended'
    where c.status = 'live'
      and (c.id = old.clip_id or c.uploader_id = old.user_id)
      and not private.has_license(c.id, c.uploader_id);
  return null;
end $$;
create trigger take_down_unlicensed after delete or update on public.licenses
  for each row execute function private.take_down_unlicensed();

create function private.count_likes() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  change integer := 0;
begin
  if tg_op <> 'DELETE' and new.liked_at is not null then change := change + 1; end if;
  if tg_op <> 'INSERT' and old.liked_at is not null then change := change - 1; end if;
  if change <> 0 then
    update public.clips set like_count = like_count + change where id = coalesce(new.clip_id, old.clip_id);
  end if;
  return null;
end $$;
create trigger count_likes after insert or delete or update of liked_at on public.interactions
  for each row execute function private.count_likes();

create function private.add_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.owner_id is not null then
    insert into public.trip_members (trip_id, user_id) values (new.id, new.owner_id);
  end if;
  return new;
end $$;
create trigger add_owner after insert on public.trips
  for each row execute function private.add_owner();

create function private.check_trip_size() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Locks the trip, so two people joining at the same moment can't both take the last seat.
  perform 1 from public.trips where id = new.trip_id for update;
  if (select count(*) from public.trip_members where trip_id = new.trip_id) >= 12 then
    raise exception 'trip is full';
  end if;
  return new;
end $$;
create trigger check_trip_size before insert on public.trip_members
  for each row execute function private.check_trip_size();

create function private.check_trip_changes() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  -- No signed-in person means the server is doing it. Deeper than one trigger means the database is
  -- passing the trip on, because the owner left.
  if me is null or pg_trigger_depth() > 1 then
    return new;
  end if;
  if new.owner_id is distinct from old.owner_id then
    if me is distinct from old.owner_id then
      raise exception 'only the owner can hand over the trip' using errcode = '42501';
    end if;
    if not exists (select 1 from public.trip_members where trip_id = new.id and user_id = new.owner_id) then
      raise exception 'the new owner must be on the trip' using errcode = '42501';
    end if;
  end if;
  if (new.starts_on, new.ends_on, new.daily_budget_amount, new.daily_budget_currency)
     is distinct from (old.starts_on, old.ends_on, old.daily_budget_amount, old.daily_budget_currency)
     and me is distinct from old.owner_id
     and not exists (select 1 from public.trip_members where trip_id = new.id and user_id = me and is_contributor) then
    raise exception 'only the owner or a contributor can change the dates or budget' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger check_trip_changes before update on public.trips
  for each row execute function private.check_trip_changes();

create function private.check_member_changes() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    return new;
  end if;
  if new.is_contributor <> old.is_contributor
     and not exists (select 1 from public.trips where id = new.trip_id and owner_id = me) then
    raise exception 'only the owner can choose contributors' using errcode = '42501';
  end if;
  if me <> new.user_id
     and (new.vote_notifications, new.keep_offline) is distinct from (old.vote_notifications, old.keep_offline) then
    raise exception 'only you can change your own settings' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger check_member_changes before update on public.trip_members
  for each row execute function private.check_member_changes();

-- Leaving, being removed and deleting an account all end here.
create function private.after_member_left() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  next_owner uuid;
begin
  select user_id into next_owner from public.trip_members
    where trip_id = old.trip_id order by joined_at, user_id limit 1;
  if next_owner is null then
    delete from public.trips where id = old.trip_id;
  else
    update public.trips set owner_id = next_owner
      where id = old.trip_id and (owner_id is null or owner_id = old.user_id);
  end if;
  return null;
end $$;
create trigger after_member_left after delete on public.trip_members
  for each row execute function private.after_member_left();

-- ---------- Who is asking ----------

create function private.is_adult() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.users
    where id = auth.uid() and birth_date <= current_date - interval '18 years');
$$;

create function private.my_trip_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select trip_id from public.trip_members where user_id = auth.uid();
$$;

/* Blocks work both ways: neither side sees the other. */
create function private.blocked_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select blocked_id from public.blocks where blocker_id = auth.uid()
  union
  select blocker_id from public.blocks where blocked_id = auth.uid();
$$;

/* Whose cities and scores I may see (PRD rule 21). */
create function private.visible_globe_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select u.id from public.users as u
  where auth.uid() is not null
    and u.id not in (select private.blocked_ids())
    and (u.id = auth.uid()
      or u.visibility = 'everyone'
      or (u.visibility = 'friends' and exists (
        select 1 from public.friendships as f
        where f.status = 'accepted'
          and (f.requester_id, f.addressee_id) in ((u.id, auth.uid()), (auth.uid(), u.id)))));
$$;

/* Whose name and photo I may see: only people I have some link to (PRD rule 23). */
create function private.visible_person_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select auth.uid()
  union select blocked_id from public.blocks where blocker_id = auth.uid()
  union select user_id from public.trip_members where trip_id in (select private.my_trip_ids())
  union (
    select requester_id from public.friendships where addressee_id = auth.uid()
    union select addressee_id from public.friendships where requester_id = auth.uid()
    union select uploader_id from public.clips where status = 'live' and uploader_id is not null
    except select private.blocked_ids());
$$;

revoke execute on all functions in schema private from public;
grant execute on function private.is_adult, private.my_trip_ids, private.blocked_ids,
  private.visible_globe_ids, private.visible_person_ids to authenticated;
grant execute on all functions in schema private to service_role;

-- ---------- What other people may see ----------

-- These three run as their owner on purpose, past row-level security, because a row rule can't hide
-- columns. Each one filters by person itself.

create view people with (security_barrier) as
  select u.id, u.name, u.username, u.photo_path,
         exists (select 1 from creators as c where c.user_id = u.id) as has_creator_badge
  from users as u
  where u.id in (select private.visible_person_ids());

create view shared_visits with (security_barrier) as
  select distinct v.user_id, v.city_id
  from visits as v
  where v.is_over and v.user_id in (select private.visible_globe_ids());
comment on view shared_visits is 'Cities only: no month, dates or days, and nowhere someone may still be.';

create view shared_rankings with (security_barrier) as
  select r.user_id, r.kind, r.country_code, r.city_id, r.reaction, r.position, r.score
  from rankings as r
  where r.kind <> 'trip' and r.user_id in (select private.visible_globe_ids());

-- ---------- Row-level security ----------

do $$
declare
  t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
  end loop;
end $$;

-- Tables without a policy below are the server's alone.
grant all on all tables in schema public to service_role;

grant select on people, shared_visits, shared_rankings to authenticated;

grant select on cities to authenticated;
create policy "signed in: read" on cities for select to authenticated using (true);

-- People

grant select on users to authenticated;
grant update (name, username, photo_path, onboarding_step, visibility, travels_for, travels_with, pace,
  daily_budget_amount, daily_budget_currency, allows_ai_planning) on users to authenticated;
create policy "own: read" on users for select to authenticated using (id = (select auth.uid()));
create policy "own: change" on users for update to authenticated using (id = (select auth.uid()));

grant select, insert (user_id, document, version), update (withdrawn_at) on consents to authenticated;
create policy "own: read" on consents for select to authenticated using (user_id = (select auth.uid()));
create policy "own: add" on consents for insert to authenticated with check (user_id = (select auth.uid()));
create policy "own: withdraw" on consents for update to authenticated using (user_id = (select auth.uid()));

grant select on strikes to authenticated;
create policy "own: read" on strikes for select to authenticated using (user_id = (select auth.uid()));

grant select on creators to authenticated;
create policy "visible person: read" on creators for select to authenticated
  using (user_id in (select private.visible_person_ids()));

grant select, insert (requester_id, addressee_id), update (status), delete on friendships to authenticated;
create policy "either side: read" on friendships for select to authenticated
  using ((select auth.uid()) in (requester_id, addressee_id));
create policy "ask" on friendships for insert to authenticated
  with check (requester_id = (select auth.uid()) and addressee_id not in (select private.blocked_ids()));
create policy "asked person: accept" on friendships for update to authenticated
  using (addressee_id = (select auth.uid())) with check (addressee_id = (select auth.uid()) and status = 'accepted');
create policy "either side: end" on friendships for delete to authenticated
  using ((select auth.uid()) in (requester_id, addressee_id));

grant select, insert (user_id, creator_id), delete on follows to authenticated;
create policy "either side: read" on follows for select to authenticated
  using ((select auth.uid()) in (user_id, creator_id));
create policy "own: add" on follows for insert to authenticated
  with check (user_id = (select auth.uid()) and creator_id not in (select private.blocked_ids()));
create policy "own: remove" on follows for delete to authenticated using (user_id = (select auth.uid()));

-- The person who is blocked is not told.
grant select, insert (blocker_id, blocked_id), delete on blocks to authenticated;
create policy "own: read" on blocks for select to authenticated using (blocker_id = (select auth.uid()));
create policy "own: add" on blocks for insert to authenticated with check (blocker_id = (select auth.uid()));
create policy "own: remove" on blocks for delete to authenticated using (blocker_id = (select auth.uid()));

grant select, insert (user_id, hidden_id), delete on board_hides to authenticated;
create policy "own: read" on board_hides for select to authenticated using (user_id = (select auth.uid()));
create policy "own: add" on board_hides for insert to authenticated with check (user_id = (select auth.uid()));
create policy "own: remove" on board_hides for delete to authenticated using (user_id = (select auth.uid()));

-- Places and clips

grant select on places to authenticated;
create policy "signed in: read, nightlife for adults" on places for select to authenticated
  using (kind <> 'nightlife' or (select private.is_adult()));

grant select on clips to authenticated;
create policy "signed in: read live, uploader: read own" on clips for select to authenticated
  using (uploader_id = (select auth.uid())
    or (status = 'live'
      and (not shows_nightlife or (select private.is_adult()))
      and (uploader_id is null or uploader_id not in (select private.blocked_ids()))));

grant select on clip_places to authenticated;
create policy "with the clip and place: read" on clip_places for select to authenticated
  using (clip_id in (select id from clips) and place_id in (select id from places));

grant select, insert (clip_id, place_id, user_id), delete on clip_place_flags to authenticated;
create policy "own: read" on clip_place_flags for select to authenticated using (user_id = (select auth.uid()));
create policy "own: add" on clip_place_flags for insert to authenticated with check (user_id = (select auth.uid()));
create policy "own: remove" on clip_place_flags for delete to authenticated using (user_id = (select auth.uid()));

grant select, insert, update, delete on interactions to authenticated;
create policy "own: everything" on interactions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Trips. Stops, ideas, polls and votes are read here and written by the server, which checks the
-- plan and counts the votes first.

grant select, insert (id, owner_id, name, city_id, starts_on, ends_on, starts_from_city_id, strae_may_suggest,
    daily_budget_amount, daily_budget_currency),
  update (owner_id, name, starts_on, ends_on, starts_from_city_id, strae_may_suggest,
    daily_budget_amount, daily_budget_currency), delete on trips to authenticated;
-- The owner is named too, because a new trip is read back before its member row exists.
create policy "members: read" on trips for select to authenticated
  using (owner_id = (select auth.uid()) or id in (select private.my_trip_ids()));
create policy "own: start" on trips for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "members: change" on trips for update to authenticated using (id in (select private.my_trip_ids()));
create policy "owner: delete" on trips for delete to authenticated using (owner_id = (select auth.uid()));

grant select, update (is_contributor, vote_notifications, keep_offline), delete on trip_members to authenticated;
create policy "members: read" on trip_members for select to authenticated
  using (trip_id in (select private.my_trip_ids()));
-- Triggers above check which of these fields each person may change.
create policy "own settings, owner: contributors" on trip_members for update to authenticated
  using (trip_id in (select private.my_trip_ids()));
create policy "leave, or owner: remove" on trip_members for delete to authenticated
  using (user_id = (select auth.uid()) or trip_id in (select id from trips where owner_id = (select auth.uid())));

grant select on trip_items, trip_ideas, trip_legs, trip_polls, poll_votes, suggestion_places to authenticated;
create policy "members: read" on trip_items for select to authenticated
  using (trip_id in (select private.my_trip_ids()));
create policy "members: read" on trip_ideas for select to authenticated
  using (trip_id in (select private.my_trip_ids()));
create policy "members: read" on trip_legs for select to authenticated
  using (trip_id in (select private.my_trip_ids()));
create policy "members: read" on trip_polls for select to authenticated
  using (trip_id in (select private.my_trip_ids()));
create policy "members: read" on poll_votes for select to authenticated
  using (poll_id in (select id from trip_polls));
create policy "members: read" on suggestion_places for select to authenticated
  using (message_id in (select id from chat_messages));

grant select, insert (id, trip_id, sender_id, kind, body, clip_id) on chat_messages to authenticated;
-- A block changes nothing here: people who share a trip go on seeing each other in it.
create policy "members: read" on chat_messages for select to authenticated
  using (trip_id in (select private.my_trip_ids()));
create policy "members: send as themselves" on chat_messages for insert to authenticated
  with check (sender_id = (select auth.uid())
    and trip_id in (select private.my_trip_ids())
    and ((kind = 'message' and clip_id is null) or (kind = 'clip' and clip_id in (select id from clips))));

-- Past trips, rankings, Want to go and cards. Friends read the shared_ views instead.

grant select, insert, update, delete on past_trips, visits, want_to, story_cards to authenticated;
create policy "own: everything" on past_trips for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own: everything, app-open for adults" on visits for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and (source <> 'app-open' or (select private.is_adult())));
create policy "own: everything" on want_to for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own: everything" on story_cards for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- A score is worked out, never typed, so the server writes rankings.
grant select, delete on rankings to authenticated;
create policy "own: read" on rankings for select to authenticated using (user_id = (select auth.uid()));
create policy "own: remove" on rankings for delete to authenticated using (user_id = (select auth.uid()));
grant select on comparisons to authenticated;
create policy "own: read" on comparisons for select to authenticated using (user_id = (select auth.uid()));

-- Notifications and reports

grant select, update (read_at) on notifications to authenticated;
create policy "own: read" on notifications for select to authenticated using (user_id = (select auth.uid()));
create policy "own: mark read" on notifications for update to authenticated using (user_id = (select auth.uid()));

grant select, update (vote, plan_change, message, friend_request, board, suggestion)
  on notification_settings to authenticated;
create policy "own: read" on notification_settings for select to authenticated using (user_id = (select auth.uid()));
create policy "own: change" on notification_settings for update to authenticated using (user_id = (select auth.uid()));

grant select, delete on push_tokens to authenticated;
create policy "own: read" on push_tokens for select to authenticated using (user_id = (select auth.uid()));
create policy "own: remove" on push_tokens for delete to authenticated using (user_id = (select auth.uid()));

grant insert (reporter_id, clip_id, person_id, message_id, reason, note) on reports to authenticated;
create policy "own: send" on reports for insert to authenticated
  with check (reporter_id = (select auth.uid()) and num_nonnulls(clip_id, person_id, message_id) = 1);
