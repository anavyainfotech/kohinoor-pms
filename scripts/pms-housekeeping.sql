CREATE TABLE IF NOT EXISTS public.pms_housekeeping_status (
  room_id TEXT NOT NULL,
  room_number TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('CLEAN', 'DIRTY', 'INSPECTED')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (room_id, room_number)
);

ALTER TABLE public.pms_housekeeping_status
  ADD COLUMN IF NOT EXISTS auto_clean_at TIMESTAMPTZ;
