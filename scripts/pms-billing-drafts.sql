BEGIN;

CREATE TABLE IF NOT EXISTS public.pms_billing_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  legal_name text NOT NULL,
  billing_address text NOT NULL,
  gstin text NOT NULL,
  invoice_prefix text NOT NULL,
  room_gst_bps integer NOT NULL CHECK (room_gst_bps BETWEEN 0 AND 10000),
  extra_gst_bps integer NOT NULL CHECK (extra_gst_bps BETWEEN 0 AND 10000),
  updated_at timestamptz NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.pms_bill_recipients (
  booking_id text PRIMARY KEY REFERENCES public.bookings(id) ON DELETE CASCADE,
  company_name text NOT NULL,
  billing_address text NOT NULL,
  gstin text NOT NULL
);

CREATE TABLE IF NOT EXISTS public.pms_bill_extra_charges (
  id uuid PRIMARY KEY,
  booking_id text NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  description text NOT NULL,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0 AND amount_paise <= 100000000),
  created_at timestamptz NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS pms_bill_extra_charges_booking_id_idx
  ON public.pms_bill_extra_charges (booking_id, created_at, id);

COMMIT;
