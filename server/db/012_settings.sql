\c ditchfest_db

-- Site settings an admin changes at runtime, one JSON value per key. First
-- key: 'fest_room' = {"club": N, "room": N}, the DITCHFEST club room the
-- in-game plugin shows and joins (services/festRoom.js, /admin). Before this
-- migration, and while the key is unset, the fest room is the first pair of
-- config PLUGIN_ROOMS.
CREATE TABLE IF NOT EXISTS settings (
  key        TEXT PRIMARY KEY,
  value      JSONB NOT NULL,
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
