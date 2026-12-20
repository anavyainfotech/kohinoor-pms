BEGIN;

ALTER TABLE public.pms_billing_settings
  ADD COLUMN IF NOT EXISTS room_gst_threshold_paise bigint NOT NULL DEFAULT 0
    CHECK (room_gst_threshold_paise >= 0),
  ADD COLUMN IF NOT EXISTS room_gst_at_or_below_bps integer NOT NULL DEFAULT 0
    CHECK (room_gst_at_or_below_bps BETWEEN 0 AND 10000),
  ALTER COLUMN extra_gst_bps DROP NOT NULL;

ALTER TABLE public.pms_bill_extra_charges
  ADD COLUMN IF NOT EXISTS sac_code text CHECK (sac_code ~ '^[0-9]{4,8}$'),
  ADD COLUMN IF NOT EXISTS gst_bps integer CHECK (gst_bps BETWEEN 0 AND 10000);

CREATE TABLE IF NOT EXISTS public.pms_invoice_sequences (
  financial_year integer NOT NULL,
  prefix text NOT NULL,
  last_number integer NOT NULL CHECK (last_number BETWEEN 1 AND 999999),
  PRIMARY KEY (financial_year, prefix)
);

CREATE TABLE IF NOT EXISTS public.pms_final_invoices (
  booking_id text PRIMARY KEY REFERENCES public.bookings(id) ON DELETE RESTRICT,
  financial_year integer NOT NULL,
  invoice_number text NOT NULL CHECK (char_length(invoice_number) BETWEEN 1 AND 16),
  issued_at timestamptz NOT NULL DEFAULT NOW(),
  issued_by text NOT NULL,
  snapshot jsonb NOT NULL,
  UNIQUE (financial_year, invoice_number)
);

COMMIT;
