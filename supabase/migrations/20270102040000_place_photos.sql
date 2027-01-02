-- Photos of cities and sights (S20 in docs/phase-1.md). Anyone with a photo's address can open it.
-- There is no policy for the bucket on purpose: only our pipeline's secret key can add, change,
-- delete or list what is in it.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('place-photos', 'place-photos', true, 5 * 1024 * 1024, '{image/jpeg}');

alter table public.cities add column photo_source text check (photo_source ~ '^https://');
alter table public.places add column photo_source text check (photo_source ~ '^https://');
comment on column public.cities.photo_source is 'The page the photo came from, kept as proof. The app doesn''t show it.';
comment on column public.places.photo_source is 'The page the photo came from, kept as proof. The app doesn''t show it.';
