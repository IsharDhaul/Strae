-- Sign-up (B1): the age check, the stored terms, usernames, and the confirmed phone number.

begin;
set local client_min_messages = warning;
create extension if not exists pgtap with schema extensions;
select plan(25);

-- Sets the sample data aside. The rollback at the end puts it back.
delete from auth.users;

create function pg_temp.person(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000002' || lpad(n::text, 2, '0'))::uuid;
$$;
create function pg_temp.sign_in(who uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', who, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.be_server() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;

insert into auth.users (id, email, raw_app_meta_data) values
  (pg_temp.person(1), 'signup1@example.com', '{"provider": "apple", "providers": ["apple"]}'),
  (pg_temp.person(2), 'signup2@example.com', '{"provider": "email", "providers": ["email"]}'),
  (pg_temp.person(3), 'signup3@example.com', '{"provider": "google", "providers": ["google"]}');
insert into auth.users (id, phone, phone_confirmed_at, raw_app_meta_data) values
  (pg_temp.person(4), '12025550104', '2026-12-01', '{"provider": "phone", "providers": ["phone"]}');
insert into auth.audit_log_entries (instance_id, id, payload, ip_address) values
  ('00000000-0000-0000-0000-000000000000', gen_random_uuid(),
    json_build_object('actor_id', pg_temp.person(1), 'actor_username', 'signup1@example.com'), ''),
  ('00000000-0000-0000-0000-000000000000', gen_random_uuid(),
    json_build_object('actor_id', pg_temp.person(2), 'actor_username', 'signup2@example.com'), '');

-- ---------- An adult ----------

select pg_temp.sign_in(pg_temp.person(1));
select is(complete_signup('2000-02-29', '2026-12-26'), 'created', 'an adult gets an account');
select results_eq(
  'select sign_up_method::text, onboarding_step::text, visibility::text, upload_tier::text, phone_verified_at from users',
  $$ values ('apple', 'name', 'only-me', 'viewer', null::timestamptz) $$,
  'which starts private, at the name step');
select results_eq(
  'select document::text, version from consents where accepted_at = now() order by 1',
  $$ values ('community-rules', '2026-12-26'), ('privacy-policy', '2026-12-26'), ('terms', '2026-12-26') $$,
  'with what they accepted, its version and when');
select is(complete_signup(current_date - 365, '2026-12-27'), 'created', 'asking again, even with a young age,');
select results_eq(
  'select u.birth_date, count(*)::int from users u join consents c on c.user_id = u.id group by 1',
  $$ values ('2000-02-29'::date, 3) $$, 'changes nothing');

-- ---------- Under 16 ----------

select pg_temp.sign_in(pg_temp.person(2));
select throws_ok($$ select complete_signup(current_date + 1, 'v1') $$, '22023', null, 'a date in the future is refused');
select throws_ok($$ select complete_signup('1850-01-01', 'v1') $$, '22023', null, 'so is an impossible age');
select throws_ok($$ select complete_signup('2000-01-01', '') $$, '22023', null, 'and signing up without the terms');
select throws_ok($$ select complete_signup(null, 'v1') $$, '22023', null, 'or without a birth date');
select is(
  complete_signup((current_date - interval '16 years' + interval '1 day')::date, 'v1'),
  'not-eligible', 'the day before a 16th birthday is too young');
select throws_ok($$ select complete_signup('2000-01-01', 'v1') $$, '42501', 'signed out',
  'and the same sign-in cannot try an older date');
select pg_temp.be_server();
select is_empty(format('select 1 from auth.users where id = %L', pg_temp.person(2)), 'the sign-in is gone');
select is_empty(format('select 1 from users where id = %L', pg_temp.person(2)), 'no account was made');
select results_eq('select payload ->> ''actor_username'' from auth.audit_log_entries',
  array['signup1@example.com'], 'and the sign-in log forgets them, and only them');

-- ---------- 16 today ----------

select pg_temp.sign_in(pg_temp.person(3));
select is(complete_signup((current_date - interval '16 years')::date, 'v1'), 'created', 'a 16th birthday is old enough');

-- ---------- Usernames ----------

select pg_temp.sign_in(pg_temp.person(1));
update users set username = 'signup_one' where id = pg_temp.person(1);
select ok(is_username_free('signup_one'), 'your own username still counts as free for you');
select pg_temp.sign_in(pg_temp.person(3));
select ok(not is_username_free('signup_one'), 'a taken username is not free');
select ok(is_username_free('signup.two_2'), 'an unused one is');
select ok(not is_username_free('Signup') and not is_username_free('ab') and not is_username_free('a b c'),
  'capitals, spaces and two letters are not allowed');

-- ---------- Confirmed phone ----------

select pg_temp.sign_in(pg_temp.person(4));
select is(complete_signup('2000-01-01', 'v1'), 'created', 'a phone number can sign up');
select is((select phone_verified_at from users), '2026-12-01'::timestamptz, 'and counts as confirmed');
select pg_temp.be_server();
update auth.users set phone = '12025550101', phone_confirmed_at = '2026-12-02' where id = pg_temp.person(1);
select is((select phone_verified_at from users where id = pg_temp.person(1)), '2026-12-02'::timestamptz,
  'a number confirmed later counts too');
update auth.users set phone = null, phone_confirmed_at = null where id = pg_temp.person(1);
select is((select phone_verified_at from users where id = pg_temp.person(1)), null, 'until it is removed');

-- ---------- Signed out ----------

select set_config('role', 'anon', true);
select throws_ok($$ select complete_signup('2000-01-01', 'v1') $$, '42501', 'permission denied for function complete_signup', 'signed-out visitors cannot create an account');
select throws_ok($$ select is_username_free('signup_one') $$, '42501', null, 'or look up usernames');

select * from finish();
rollback;
