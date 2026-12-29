BEGIN;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS invoice_note TEXT;
ALTER TABLE public.pms_walk_in_details
  DROP CONSTRAINT IF EXISTS pms_walk_in_details_check1,
  ADD CONSTRAINT pms_walk_in_details_check1 CHECK (
    (arrived_at IS NULL AND NOT id_verified)
    OR (arrived_at IS NOT NULL AND NULLIF(guest_address, '') IS NOT NULL AND id_verified)
  );
COMMIT;
