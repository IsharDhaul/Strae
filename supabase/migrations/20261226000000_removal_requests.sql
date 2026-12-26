-- Requests to take a clip down, sent from the forms on Strae's website (B12 in docs/phase-1.md).
-- They hold names and contact details, so only the server can read them, and they never go to an
-- AI model (hard rule 6).

create type removal_request_kind as enum ('copyright', 'intimate-image');

create table removal_requests (
  reference text primary key,
  kind removal_request_kind not null,
  signature text not null check (char_length(signature) between 1 and 200),
  on_behalf_of text check (char_length(on_behalf_of) <= 200),
  email text not null check (char_length(email) <= 320),
  phone text check (char_length(phone) <= 50),
  address text check (char_length(address) <= 500),
  clip_location text not null check (char_length(clip_location) between 1 and 2000),
  original_work text check (char_length(original_work) <= 2000),
  details text check (char_length(details) <= 2000),
  shows_minor boolean not null default false,
  received_at timestamptz not null default now(),
  due_at timestamptz not null default now() + interval '48 hours',
  handled_at timestamptz,
  outcome text,
  check (kind <> 'copyright' or original_work is not null)
);
comment on table removal_requests is
  'Copyright and intimate-image requests. due_at is the 48-hour limit. Never send these to an AI model.';
create index on removal_requests (due_at) where handled_at is null;

alter table removal_requests enable row level security;
revoke all on removal_requests from anon, authenticated;
grant select, insert, update on removal_requests to service_role;
