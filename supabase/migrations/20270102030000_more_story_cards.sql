-- Story cards (S12) now come in eight styles, and three of them are not about a finished trip: an
-- invite tag is for a trip still ahead, and your globe and a place card belong to no trip. This only
-- adds: nothing already saved changes.

alter type card_style add value if not exists 'in-four';
alter type card_style add value if not exists 'title-card';
alter type card_style add value if not exists 'contact-sheet';
alter type card_style add value if not exists 'invite-tag';
alter type card_style add value if not exists 'globe';
alter type card_style add value if not exists 'place';

alter type card_number add value if not exists 'miles';
alter type card_number add value if not exists 'score';
alter type card_number add value if not exists 'friends';
alter type card_number add value if not exists 'plan';

-- A card with no past trip keeps a null here. The key to past_trips is only checked when it is set.
alter table story_cards alter column past_trip_id drop not null;
