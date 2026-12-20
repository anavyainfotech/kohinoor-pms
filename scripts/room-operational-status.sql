ALTER TABLE room_outages
  ADD COLUMN IF NOT EXISTS operational_status TEXT
  CHECK (operational_status IN ('inactive', 'maintenance'));

CREATE UNIQUE INDEX IF NOT EXISTS room_outages_operational_status_idx
  ON room_outages (room_id, room_number)
  WHERE operational_status IS NOT NULL;
