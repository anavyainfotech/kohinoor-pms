CREATE TABLE IF NOT EXISTS room_outages (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  room_number TEXT NOT NULL CHECK (room_number ~ '^[0-9]{3}$'),
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (start_date < end_date)
);

CREATE INDEX IF NOT EXISTS room_outages_room_range_idx
  ON room_outages (room_id, start_date, end_date);
