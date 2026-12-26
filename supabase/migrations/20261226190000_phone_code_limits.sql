-- Limits on phone codes (PRD section 6.1). Each text costs money, and people run up other companies'
-- bills on purpose. The send-code function asks here before it sends anything.

comment on table public.code_requests is
  'Phone codes asked for in the last 30 days, with the number and the network address scrambled. Enforces the limits.';
create index on public.code_requests (created_at);

create function public.start_code_request(phone_hash text, device_hash text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  limits jsonb := (select value from public.config where key = 'phone_code_limits');
  who text;
  span text;
  most integer;
  sent integer;
  new_id uuid;
begin
  if phone_hash is null or device_hash is null then
    raise exception 'a number and a device' using errcode = '22023';
  end if;
  -- One at a time, so many requests at once can't slip past together.
  perform pg_advisory_xact_lock(hashtext('phone codes'));
  foreach who in array array['number', 'device', 'everyone'] loop
    foreach span in array array['hour', 'day'] loop
      most := (limits -> who ->> span)::integer;
      -- Without its limits it sends nothing, rather than everything.
      if most is null then
        raise exception 'phone_code_limits is missing % per %', who, span using errcode = '55000';
      end if;
      select count(*) into sent from public.code_requests as r
        where r.created_at > now() - ('1 ' || span)::interval
          and (who <> 'number' or r.phone_hash = start_code_request.phone_hash)
          and (who <> 'device' or r.device_hash = start_code_request.device_hash);
      if sent >= most then
        return null;
      end if;
    end loop;
  end loop;
  delete from public.code_requests as r where r.created_at < now() - interval '30 days';
  insert into public.code_requests (phone_hash, device_hash, country_code, result)
    values (start_code_request.phone_hash, start_code_request.device_hash, 'US', 'started') returning id into new_id;
  return new_id;
end $$;
comment on function public.start_code_request is
  'Counts a phone code and returns its ID, or nothing when a limit is reached. The limits are in config under phone_code_limits: number, device and everyone, each per hour and per day. Server only.';
revoke execute on function public.start_code_request from public, anon, authenticated;
grant execute on function public.start_code_request to service_role;
