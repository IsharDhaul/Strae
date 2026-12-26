-- Limits on phone codes: per number, per device and overall, each hour and each day.

begin;
set local client_min_messages = warning;
create extension if not exists pgtap with schema extensions;
select plan(13);

delete from code_requests;
delete from config where key = 'phone_code_limits';

create function pg_temp.ask(phone text, device text, times int default 1) returns bigint language sql as $$
  select count(public.start_code_request(phone, device)) from generate_series(1, times);
$$;
create function pg_temp.later(wait interval) returns void language sql as $$
  update public.code_requests set created_at = created_at - wait;
$$;

select throws_ok($$ select start_code_request('a', 'x') $$, '55000', null, 'no limits set: nothing is sent');
insert into config (key, value) values ('phone_code_limits',
  '{"number": {"hour": 2, "day": 3}, "device": {"hour": 4, "day": 5}, "everyone": {"hour": 7, "day": 9}}');

select is(pg_temp.ask('a', 'x', 5), 2::bigint, 'two an hour to one number');
select is(pg_temp.ask('b', 'x', 5), 2::bigint, 'another number has its own two');
select is(pg_temp.ask('c', 'x'), 0::bigint, 'but one device stops at four an hour');
select is(pg_temp.ask('c', 'y', 5), 2::bigint, 'another device goes on');
select is(pg_temp.ask('d', 'z', 5), 1::bigint, 'and everyone together stops at seven an hour');
select is((select count(*)::int from code_requests), 7, 'a refused one is not counted');

select pg_temp.later('61 minutes');
select is(pg_temp.ask('a', 'z', 5), 1::bigint, 'an hour later, the number has one left for the day');
select is(pg_temp.ask('e', 'x', 5), 1::bigint, 'and so has the device');
select is(pg_temp.ask('f', 'w', 5), 0::bigint, 'everyone together stops at nine a day');
select pg_temp.later('24 hours');
select is(pg_temp.ask('a', 'x', 5), 2::bigint, 'the next day starts again');

select pg_temp.later('31 days');
select pg_temp.ask('a', 'x');
select is((select count(*)::int from code_requests), 1, 'nothing is kept past 30 days');

select set_config('role', 'authenticated', true);
select throws_ok($$ select start_code_request('a', 'x') $$, '42501', null, 'only the server can ask');

select * from finish();
rollback;
