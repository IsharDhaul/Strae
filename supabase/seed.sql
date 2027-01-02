-- Sample people, places and trips for a private copy of the database. `supabase start` and
-- `supabase db reset` load this; nothing loads it into the real project, and it must stay that way,
-- because everyone here has the same known password.
--
-- Sign in with <name>@example.com and the password "sample-password". The names match the sample
-- people in the app: me, ana, ben, cleo, dev and elif, plus teo, who is 16.
--   me and ana are friends, me and ben are friends, cleo has asked me, dev is a creator, and
--   elif knows nobody.
-- The cities and landmarks are real but only samples. Our launch cities are private.

-- ---------- People ----------

create temp table seed_people (n int, handle text, name text, born date);
insert into seed_people values
  (1, 'me', 'Your Sample', '2003-05-14'),
  (2, 'ana', 'Ana Sample', '2002-02-02'),
  (3, 'ben', 'Ben Sample', '2001-03-03'),
  (4, 'cleo', 'Cleo Sample', '2000-04-04'),
  (5, 'dev', 'Dev Sample', '1998-05-05'),
  (6, 'elif', 'Elif Sample', '1999-06-06'),
  (7, 'teo', 'Teo Sample', (current_date - interval '16 years 6 months')::date);

create function pg_temp.person(which text) returns uuid language sql as $$
  select ('00000000-0000-4000-a000-00000000000' || n)::uuid from seed_people where handle = which;
$$;

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change, email_change_token_new)
select '00000000-0000-0000-0000-000000000000', pg_temp.person(handle), 'authenticated', 'authenticated',
  handle || '@example.com', extensions.crypt('sample-password', extensions.gen_salt('bf')), now(),
  '{"provider": "email", "providers": ["email"]}', '{}', now(), now(), '', '', '', ''
from seed_people;

insert into auth.identities (id, provider_id, user_id, identity_data, provider, created_at, updated_at)
select gen_random_uuid(), pg_temp.person(handle)::text, pg_temp.person(handle),
  jsonb_build_object('sub', pg_temp.person(handle), 'email', handle || '@example.com', 'email_verified', true),
  'email', now(), now()
from seed_people;

insert into public.users (id, name, username, birth_date, sign_up_method, onboarding_step, visibility,
  travels_for, travels_with, pace, daily_budget_amount, daily_budget_currency)
select pg_temp.person(handle), name, 'sample_' || handle, born, 'email', 'done', 'friends',
  '{food,culture}', 'friends', 'balanced', 120, 'USD'
from seed_people;
-- Cleo keeps the private default. Me, Ben and Dev can post; Ana has no confirmed phone.
update public.users set visibility = 'only-me' where username = 'sample_cleo';
update public.users set visibility = 'everyone' where username = 'sample_dev';
update public.users set phone_verified_at = now(), upload_tier = 'uploader' where username in ('sample_me', 'sample_ben');
update public.users set upload_tier = 'creator' where username = 'sample_dev';

insert into public.consents (user_id, document, version)
select pg_temp.person(handle), document, 'sample'
from seed_people cross join unnest(array['terms', 'privacy-policy']::public.consent_document[]) as document;

insert into public.friendships (requester_id, addressee_id, status) values
  (pg_temp.person('me'), pg_temp.person('ana'), 'accepted'),
  (pg_temp.person('ben'), pg_temp.person('me'), 'accepted'),
  (pg_temp.person('cleo'), pg_temp.person('me'), 'requested');
insert into public.follows (user_id, creator_id) values (pg_temp.person('me'), pg_temp.person('dev'));

-- ---------- Cities and places ----------

insert into public.cities (id, name, country_code, country, latitude, longitude) values
  (2267057, 'Lisbon', 'PT', 'Portugal', 38.725, -9.15),
  (2735943, 'Porto', 'PT', 'Portugal', 41.148, -8.611),
  (1857910, 'Kyoto', 'JP', 'Japan', 35.021, 135.754),
  (1853909, 'Osaka', 'JP', 'Japan', 34.694, 135.501),
  (1581130, 'Hanoi', 'VN', 'Vietnam', 21.024, 105.841),
  (3522507, 'Oaxaca', 'MX', 'Mexico', 17.06, -96.725);

insert into public.creators (user_id, city_id) values (pg_temp.person('dev'), 2267057);

create function pg_temp.id(kind text, n int) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-' || case kind when 'place' then 'b000' when 'clip' then 'b001'
    when 'trip' then 'b002' when 'poll' then 'b003' when 'past' then 'b004' end || '-' || lpad(n::text, 12, '0'))::uuid;
$$;

insert into public.places (id, name, kind, city_id, latitude, longitude, sources) values
  (pg_temp.id('place', 1), 'Torre de Belém', 'sight', 2267057, 38.6916, -9.216, '{sample}'),
  (pg_temp.id('place', 2), 'Mosteiro dos Jerónimos', 'sight', 2267057, 38.6979, -9.2068, '{sample}'),
  (pg_temp.id('place', 3), 'Castelo de São Jorge', 'sight', 2267057, 38.7139, -9.1335, '{sample}'),
  (pg_temp.id('place', 4), 'Museu Nacional do Azulejo', 'culture', 2267057, 38.7247, -9.1137, '{sample}'),
  (pg_temp.id('place', 5), 'Miradouro da Senhora do Monte', 'outdoors', 2267057, 38.7191, -9.1328, '{sample}'),
  (pg_temp.id('place', 6), 'Ponte Luís I', 'sight', 2735943, 41.1399, -8.6094, '{sample}'),
  (pg_temp.id('place', 7), 'Fushimi Inari Taisha', 'worship', 1857910, 34.9671, 135.7727, '{sample}'),
  (pg_temp.id('place', 8), 'Monte Albán', 'sight', 3522507, 17.0436, -96.7677, '{sample}'),
  (pg_temp.id('place', 9), 'Sample Bar', 'nightlife', 2267057, 38.7115, -9.1445, '{sample}');
-- Without its category it would count as a casino or adult venue.
update public.places set category = 'bar' where id = pg_temp.id('place', 9);

-- ---------- Clips. The videos do not exist, so they will not play ----------

insert into public.clips (id, source, uploader_id, status, caption, city_id, duration_seconds,
  video_playback_id, shows_nightlife, confirmed_ownership_at, reviewed_at) values
  (pg_temp.id('clip', 1), 'strae-short', null, 'in-review', 'Sample: the view before the crowds', 2267057, 12, 'sample-1', false, null, now()),
  (pg_temp.id('clip', 2), 'creator-upload', pg_temp.person('dev'), 'in-review', 'Sample: tiles, all of them', 2267057, 24, 'sample-2', false, now(), now()),
  (pg_temp.id('clip', 3), 'user-upload', pg_temp.person('ben'), 'in-review', 'Sample: ten thousand gates', 1857910, 31, 'sample-3', false, now(), now()),
  (pg_temp.id('clip', 4), 'user-upload', pg_temp.person('ben'), 'in-review', 'Sample: last round', 2267057, 15, 'sample-4', true, now(), now()),
  (pg_temp.id('clip', 5), 'user-upload', pg_temp.person('me'), 'in-review', 'Sample: waiting for a person to check it', 2735943, 18, 'sample-5', false, now(), null);
insert into public.licenses (kind, clip_id, user_id, terms_version, proof_method) values
  ('stock', pg_temp.id('clip', 1), null, 'sample', 'sample'),
  ('creator', null, pg_temp.person('dev'), 'sample', 'sample'),
  ('upload', pg_temp.id('clip', 3), pg_temp.person('ben'), 'sample', 'sample'),
  ('upload', pg_temp.id('clip', 4), pg_temp.person('ben'), 'sample', 'sample'),
  ('upload', pg_temp.id('clip', 5), pg_temp.person('me'), 'sample', 'sample');
insert into public.strae_shorts (clip_id, shot_list, footage) values
  (pg_temp.id('clip', 1), '{"sample": true}', '[{"id": "sample", "author": "Sample Author", "url": "https://example.com"}]');
update public.clips set status = 'live' where reviewed_at is not null;

insert into public.clip_places (clip_id, place_id, at_second, is_confirmed) values
  (pg_temp.id('clip', 1), pg_temp.id('place', 5), 0, true),
  (pg_temp.id('clip', 2), pg_temp.id('place', 4), 2, true),
  (pg_temp.id('clip', 2), pg_temp.id('place', 3), 14, true),
  (pg_temp.id('clip', 3), pg_temp.id('place', 7), 0, true),
  (pg_temp.id('clip', 4), pg_temp.id('place', 9), 0, true);
insert into public.interactions (user_id, clip_id, liked_at) values
  (pg_temp.person('me'), pg_temp.id('clip', 1), now()),
  (pg_temp.person('me'), pg_temp.id('clip', 2), now()),
  (pg_temp.person('ana'), pg_temp.id('clip', 2), now());

-- ---------- Trips: a group trip with a plan and an open vote, and a solo trip with only an idea ----------

insert into public.trips (id, owner_id, name, city_id, starts_on, ends_on, budget_amount, budget_currency, plan_checked_at) values
  (pg_temp.id('trip', 1), pg_temp.person('me'), 'Sample Lisbon', 2267057, current_date + 20, current_date + 22, 300, 'USD', now()),
  (pg_temp.id('trip', 2), pg_temp.person('me'), 'Sample Oaxaca', 3522507, null, null, null, null, null);
insert into public.trip_members (trip_id, user_id) values
  (pg_temp.id('trip', 1), pg_temp.person('ana')),
  (pg_temp.id('trip', 1), pg_temp.person('ben')),
  (pg_temp.id('trip', 1), pg_temp.person('teo'));
insert into public.trip_legs (trip_id, position, mode, from_city_id, to_city_id, day, departs_at, arrives_at, service_name) values
  (pg_temp.id('trip', 1), 1, 'plane', null, 2735943, current_date + 20, '07:10', '09:30', 'Sample flight'),
  (pg_temp.id('trip', 1), 2, 'train', 2735943, 2267057, current_date + 20, '10:40', '13:50', 'Sample train');
insert into public.trip_items (trip_id, place_id, day, starts_at, ends_at, travel_mode, travel_minutes, reason, clip_id) values
  (pg_temp.id('trip', 1), pg_temp.id('place', 3), current_date + 20, '15:30', '17:00', null, null, 'Sample: from a clip two of you liked', pg_temp.id('clip', 2)),
  (pg_temp.id('trip', 1), pg_temp.id('place', 5), current_date + 20, '17:20', '18:30', 'walk', 14, 'Sample: close by, and best at sunset', pg_temp.id('clip', 1)),
  (pg_temp.id('trip', 1), pg_temp.id('place', 2), current_date + 21, '10:00', '11:30', null, null, 'Sample: quietest in the morning', null);
insert into public.trip_polls (id, trip_id, place_id, kind, clip_id, proposed_by) values
  (pg_temp.id('poll', 1), pg_temp.id('trip', 1), pg_temp.id('place', 4), 'add', pg_temp.id('clip', 2), pg_temp.person('ana'));
insert into public.poll_votes (poll_id, user_id, answer) values
  (pg_temp.id('poll', 1), pg_temp.person('ana'), 'yes'),
  (pg_temp.id('poll', 1), pg_temp.person('ben'), 'no');
insert into public.trip_ideas (trip_id, place_id, added_by) values
  (pg_temp.id('trip', 2), pg_temp.id('place', 8), pg_temp.person('me'));
insert into public.chat_messages (trip_id, sender_id, kind, body, clip_id, poll_id, day, created_at) values
  (pg_temp.id('trip', 1), pg_temp.person('ana'), 'joined', null, null, null, null, now() - interval '3 hours'),
  (pg_temp.id('trip', 1), pg_temp.person('ana'), 'message', 'Sample: can we fit the tile museum in?', null, null, null, now() - interval '2 hours'),
  (pg_temp.id('trip', 1), pg_temp.person('ana'), 'vote', null, null, pg_temp.id('poll', 1), null, now() - interval '1 hour'),
  (pg_temp.id('trip', 1), null, 'suggestion', 'Sample: the second afternoon is free', null, null, current_date + 21, now());
insert into public.suggestion_places (message_id, place_id)
  select id, pg_temp.id('place', 1) from public.chat_messages where kind = 'suggestion';
insert into public.notifications (user_id, kind, body, opens, trip_id, poll_id) values
  (pg_temp.person('me'), 'vote', 'Sample: a vote needs you',
   jsonb_build_object('kind', 'chat', 'tripId', pg_temp.id('trip', 1)), pg_temp.id('trip', 1), pg_temp.id('poll', 1));

-- ---------- Past trips, rankings and Want to go ----------

insert into public.past_trips (id, user_id, name, added_from, month) values
  (pg_temp.id('past', 1), pg_temp.person('me'), 'Sample Japan', 'photos', '2025-04'),
  (pg_temp.id('past', 2), pg_temp.person('me'), 'Sample Hanoi', 'by-hand', null),
  (pg_temp.id('past', 3), pg_temp.person('ana'), 'Sample Portugal', 'photos', '2025-09'),
  (pg_temp.id('past', 4), pg_temp.person('cleo'), 'Sample Mexico', 'photos', '2024-11');
insert into public.visits (user_id, past_trip_id, city_id, position, days, miles_from_previous, travel_mode, source, is_over) values
  (pg_temp.person('me'), pg_temp.id('past', 1), 1857910, 1, 5, null, null, 'photos', true),
  (pg_temp.person('me'), pg_temp.id('past', 1), 1853909, 2, 2, 27, 'train', 'photos', true),
  (pg_temp.person('me'), pg_temp.id('past', 2), 1581130, 1, null, null, null, 'by-hand', true),
  (pg_temp.person('ana'), pg_temp.id('past', 3), 2267057, 1, 4, null, null, 'photos', true),
  (pg_temp.person('ana'), pg_temp.id('past', 3), 2735943, 2, 3, 170, 'train', 'photos', true),
  (pg_temp.person('cleo'), pg_temp.id('past', 4), 3522507, 1, 6, null, null, 'photos', true);
insert into public.rankings (user_id, kind, city_id, reaction, position, score) values
  (pg_temp.person('me'), 'city', 1857910, 'loved', 1, 10),
  (pg_temp.person('me'), 'city', 1853909, 'fine', 2, 6.6),
  (pg_temp.person('ana'), 'city', 2267057, 'loved', 1, 10);
insert into public.want_to (user_id, city_id, reason, friend_id) values
  (pg_temp.person('me'), 2735943, 'friend', pg_temp.person('ana'));
insert into public.want_to (user_id, place_id, reason, clip_id) values
  (pg_temp.person('me'), pg_temp.id('place', 4), 'clip', pg_temp.id('clip', 2));
