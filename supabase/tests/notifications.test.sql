-- Notifications (B8): what writes a line behind the bell, who gets it, and push tokens.

begin;
set local client_min_messages = warning;
create extension if not exists pgtap with schema extensions;
select plan(25);

-- Sets the sample data aside. The rollback at the end puts it back.
truncate users, cities, places, clips cascade;
delete from auth.users;

create function pg_temp.person(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000009' || lpad(n::text, 2, '0'))::uuid;
$$;
create function pg_temp.sign_in(n int) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', pg_temp.person(n), 'role', 'authenticated')::text, true);
$$;
create function pg_temp.be_server() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.trip() returns uuid language sql as $$ select '00000000-0000-4000-8000-0000000009d1'::uuid; $$;
create function pg_temp.place(n int) returns uuid language sql as $$ select ('00000000-0000-4000-8000-0000000009b' || n)::uuid; $$;
-- Every line there is, as "person: line", then a clean slate.
create function pg_temp.lines() returns text language plpgsql as $$
declare
  found text;
begin
  perform pg_temp.be_server();
  select string_agg(right(user_id::text, 1) || ': ' || body, ', ' order by user_id, body) into found from public.notifications;
  delete from public.notifications;
  return found;
end $$;

insert into auth.users (id, email) select pg_temp.person(n), 'notes' || n || '@example.com' from generate_series(1, 4) as n;
insert into users (id, name, username, birth_date, sign_up_method)
  select pg_temp.person(n), 'P' || n, 'notes_' || n, '1999-01-01', 'email' from generate_series(1, 4) as n;
insert into cities (id, name, country_code, country, latitude, longitude) values (900000001, 'Testville', 'PT', 'Portugal', 1, 1);
insert into places (id, name, kind, city_id, latitude, longitude)
  select pg_temp.place(n), 'Place ' || n, 'sight', 900000001, 1, 1 from generate_series(1, 4) as n;
insert into trips (id, owner_id, name, city_id, starts_on, ends_on) values
  (pg_temp.trip(), pg_temp.person(1), 'Group', 900000001, current_date + 5, current_date + 6);
insert into trip_members (trip_id, user_id) values (pg_temp.trip(), pg_temp.person(2)), (pg_temp.trip(), pg_temp.person(3));
insert into trip_items (id, trip_id, place_id, day, starts_at, ends_at, reason) values
  (pg_temp.place(9), pg_temp.trip(), pg_temp.place(4), current_date + 5, '10:00', '11:00', 'x');

-- ---------- Votes and the plan ----------

select is(pg_temp.lines(), null, 'joining a trip tells nobody anything');
select pg_temp.sign_in(1);
select propose_places(pg_temp.trip(), array[pg_temp.place(1), pg_temp.place(2)]);
select pg_temp.sign_in(2);
select results_eq('select kind::text, opens, actor_id, poll_id is not null from notifications',
  $$ select 'vote', jsonb_build_object('kind', 'chat', 'tripId', pg_temp.trip()), pg_temp.person(1), true $$, 'a line opens the chat with the vote');
select is(pg_temp.lines(), '2: P1 put a place to the vote, 3: P1 put a place to the vote', 'several places at once are one line each, and not for whoever asked');
select pg_temp.sign_in(1);
select propose_removal(pg_temp.place(9));
select is(pg_temp.lines(), '2: P1 asked to drop a stop, 3: P1 asked to drop a stop', 'so is asking to drop a stop');
select pg_temp.sign_in(2);
select cast_vote((select id from trip_polls where kind = 'remove'), 'yes');
select is(pg_temp.lines(), '1: The group voted to drop a stop, 2: The group voted to drop a stop, 3: The group voted to drop a stop', 'and dropping it tells everyone');
select pg_temp.sign_in(1);
update trips set starts_on = starts_on + 1, ends_on = ends_on + 1;
select is(pg_temp.lines(), '2: P1 changed the dates, 3: P1 changed the dates', 'new dates tell the others');
select pg_temp.sign_in(1);
update trips set name = 'New name', starts_on = starts_on;
select is(pg_temp.lines(), null, 'a new name does not');

-- ---------- Chat ----------

select pg_temp.sign_in(1);
insert into chat_messages (trip_id, sender_id, kind, body) values (pg_temp.trip(), pg_temp.person(1), 'message', 'Secret plans');
select pg_temp.sign_in(2);
insert into chat_messages (trip_id, sender_id, kind, body) values (pg_temp.trip(), pg_temp.person(2), 'message', 'Two');
select is(pg_temp.lines(), '1: P2 sent a message, 2: P1 sent a message, 3: P2 sent a message', 'one unread line for each chat, never with what was said');
select pg_temp.sign_in(1);
insert into chat_messages (trip_id, sender_id, kind, body) values (pg_temp.trip(), pg_temp.person(1), 'message', 'One');
select pg_temp.sign_in(2);
update notifications set read_at = now();
select pg_temp.sign_in(1);
insert into chat_messages (trip_id, sender_id, kind, body) values (pg_temp.trip(), pg_temp.person(1), 'message', 'Two');
select pg_temp.sign_in(2);
select is((select count(*)::int from notifications), 2, 'one already read stays, and a new one comes');
select is((select count(*)::int from notifications where user_id <> pg_temp.person(2)), 0, 'and nobody sees anyone else''s');
select pg_temp.be_server();
delete from notifications;
insert into chat_messages (trip_id, kind, body, day) values (pg_temp.trip(), 'suggestion', 'x', current_date + 6);
select is(pg_temp.lines(), '1: Strae has an idea for your trip, 2: Strae has an idea for your trip, 3: Strae has an idea for your trip', 'Strae''s suggestions tell everyone');

-- ---------- Leaving ----------

insert into chat_messages (trip_id, sender_id, kind, body) values (pg_temp.trip(), pg_temp.person(1), 'message', 'x');
delete from trip_members where user_id = pg_temp.person(3);
select is(pg_temp.lines(), '2: P1 sent a message', 'someone who leaves loses the lines about that trip');

-- ---------- Friends ----------

select pg_temp.sign_in(1);
insert into friendships (requester_id, addressee_id) values (pg_temp.person(1), pg_temp.person(4));
select pg_temp.sign_in(4);
select results_eq('select kind::text, body, opens from notifications', $$ values ('friend-request', 'P1 wants to be friends', '{"kind": "friends"}'::jsonb) $$, 'a request tells the person asked');
select pg_temp.sign_in(1);
delete from friendships;
select is(pg_temp.lines(), null, 'and taking it back takes the line away');
select pg_temp.sign_in(1);
insert into friendships (requester_id, addressee_id) values (pg_temp.person(1), pg_temp.person(4));
select pg_temp.sign_in(4);
insert into blocks (blocker_id, blocked_id) values (pg_temp.person(4), pg_temp.person(1));
select is(pg_temp.lines(), null, 'so does a block');

-- ---------- Push tokens ----------

select pg_temp.sign_in(1);
select save_push_token('phone-1');
select save_push_token('phone-1');
select is((select count(*)::int from push_tokens), 1, 'a phone is saved once');
select pg_temp.sign_in(2);
select save_push_token('phone-1');
select is((select count(*)::int from push_tokens), 1, 'and moves to whoever signs in on it');
select pg_temp.sign_in(1);
select is((select count(*)::int from push_tokens), 0, 'away from the last person');
select throws_ok($$ select save_push_token('') $$, '22023', null, 'an empty one is refused');
select throws_ok($$ insert into push_tokens (token, user_id) values ('x', pg_temp.person(1)) $$, '42501', null, 'and the app cannot write one directly');
select throws_ok($$ insert into notifications (user_id, kind, body, opens) values (pg_temp.person(1), 'vote', 'x', '{}') $$, '42501', null, 'or make up a notification');

-- ---------- Deleting ----------

select pg_temp.sign_in(1);
select lives_ok('delete from trips', 'a trip with lines can be deleted');
select pg_temp.be_server();
select is((select count(*)::int from notifications where trip_id is not null), 0, 'and they go with it');
select lives_ok('delete from auth.users', 'so can everyone');
select set_config('role', 'anon', true);
select throws_ok($$ select save_push_token('x') $$, '42501', 'permission denied for function save_push_token', 'signed out: no tokens');

select * from finish();
rollback;
