CREATE TABLE IF NOT EXISTS public.pms_guest_kyc (
  booking_id TEXT PRIMARY KEY,
  id_type TEXT NOT NULL CHECK (id_type IN ('AADHAAR', 'PAN', 'PASSPORT', 'DRIVING_LICENCE', 'VOTER_ID')),
  id_number TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
