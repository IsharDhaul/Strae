-- The server side of sign-up (B1 in docs/phase-1.md, PRD section 6.2). Supabase has already checked
-- who the person is, by code, Apple or Google. These run after that, as the person.

-- Runs as one step, so an account can never exist without its accepted terms.
create function public.complete_signup(birth_date date, terms_version text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  login auth.users;
begin
  select * into login from auth.users where id = me;
  if not found then
    raise exception 'signed out' using errcode = '42501';
  end if;
  -- First, so that asking twice, after a lost answer, never touches an account that exists.
  if exists (select 1 from public.users where id = me) then
    return 'created';
  end if;
  if birth_date is null or birth_date > current_date or birth_date < current_date - interval '120 years' then
    raise exception 'not a birth date' using errcode = '22023';
  end if;
  if terms_version is null or char_length(terms_version) not between 1 and 40 then
    raise exception 'terms not accepted' using errcode = '22023';
  end if;

  if birth_date > current_date - interval '16 years' then
    -- Nothing is kept. Supabase's own log of sign-ins holds the email or phone, so it goes too.
    delete from auth.audit_log_entries where payload ->> 'actor_id' = me::text;
    delete from auth.flow_state where user_id = me;
    delete from auth.users where id = me;
    return 'not-eligible';
  end if;

  insert into public.users (id, birth_date, sign_up_method, phone_verified_at)
    values (me, birth_date, (login.raw_app_meta_data ->> 'provider')::public.sign_up_method, login.phone_confirmed_at);
  insert into public.consents (user_id, document, version)
    select me, document, terms_version
    from unnest(array['terms', 'privacy-policy', 'community-rules']::public.consent_document[]) as document;
  return 'created';
end $$;
comment on function public.complete_signup is
  'Checks the age, then creates the account and stores the accepted terms, privacy policy and community rules, which share one version. Returns created or not-eligible.';
revoke execute on function public.complete_signup from public, anon;
grant execute on function public.complete_signup to authenticated;

-- Answers for one exact name and says nothing about who has it (PRD rule 23).
create function public.is_username_free(username text) returns boolean
language sql stable security definer set search_path = '' as $$
  select is_username_free.username ~ '^[a-z0-9_.]{3,30}$'
    and not exists (
      select 1 from public.users as u
      where u.username = is_username_free.username and u.id <> auth.uid());
$$;
revoke execute on function public.is_username_free from public, anon;
grant execute on function public.is_username_free to authenticated;

-- Keeps "confirmed phone" true to what Supabase knows when someone adds, changes or removes a
-- number later. Posting a clip depends on it.
create function private.copy_phone_check() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.users set phone_verified_at = new.phone_confirmed_at where id = new.id;
  return null;
end $$;
create trigger copy_phone_check after update of phone, phone_confirmed_at on auth.users
  for each row when (old.phone is distinct from new.phone
    or old.phone_confirmed_at is distinct from new.phone_confirmed_at)
  execute function private.copy_phone_check();
