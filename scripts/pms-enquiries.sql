CREATE TABLE IF NOT EXISTS public.pms_enquiries (
  id TEXT PRIMARY KEY,
  guest_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  check_in TEXT,
  check_out TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'NEW' CHECK (status IN ('NEW', 'FOLLOW_UP', 'CONVERTED', 'CLOSED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
