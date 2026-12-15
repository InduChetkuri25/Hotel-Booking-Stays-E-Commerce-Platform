CREATE TABLE IF NOT EXISTS listing_checks (
  property_id TEXT PRIMARY KEY REFERENCES properties(id),
  local_id TEXT NOT NULL, couples TEXT NOT NULL, view_name TEXT NOT NULL,
  reference TEXT NOT NULL, submitted TEXT NOT NULL,
  reviewed TEXT, reviewer TEXT REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS checks_by_review ON listing_checks(reviewed);
CREATE INDEX IF NOT EXISTS room_types_by_property ON room_types(property_id);
CREATE INDEX IF NOT EXISTS units_by_room ON room_units(room_id);
CREATE INDEX IF NOT EXISTS user_trips ON reservations(user_id,created);
CREATE INDEX IF NOT EXISTS images_by_property ON property_images(property_id);
CREATE INDEX IF NOT EXISTS sessions_by_user ON sessions(user_id);
