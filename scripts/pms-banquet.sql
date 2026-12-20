CREATE TABLE IF NOT EXISTS public.pms_banquet_events (
  id TEXT PRIMARY KEY,
  event_name TEXT NOT NULL,
  host_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  hall_name TEXT NOT NULL,
  event_date TEXT NOT NULL,
  total_paise INTEGER NOT NULL DEFAULT 0,
  advance_paise INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ENQUIRY' CHECK (status IN ('ENQUIRY', 'CONFIRMED', 'COMPLETED', 'CANCELLED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
