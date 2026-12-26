-- Lets a place remember its ID at Mapbox, so a live lookup can ask for it directly.

-- Not unique: Overture sometimes lists one real place twice, and both rows match one Mapbox place.
alter table places add column mapbox_id text check (mapbox_id <> '');
comment on column places.mapbox_id is
  'Saved when someone looks the place up, never by a scan. The ID only: Mapbox does not let us keep its hours or other details. It can change or drop an ID at any time, so if one stops working, search again.';
