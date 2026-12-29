BEGIN;

CREATE TABLE IF NOT EXISTS public.pms_walk_in_details (
  booking_id text PRIMARY KEY REFERENCES public.bookings(id) ON DELETE CASCADE,
  payment_amount numeric(12, 2),
  payment_mode text CHECK (payment_mode IN ('CASH', 'UPI', 'CARD')),
  payment_reference text,
  guest_address text,
  id_verified boolean NOT NULL DEFAULT false,
  manual_walk_in boolean NOT NULL DEFAULT false,
  arrived_at timestamptz,
  CHECK (
    (payment_amount IS NULL AND payment_mode IS NULL AND payment_reference IS NULL)
    OR (payment_amount > 0 AND payment_mode IS NOT NULL
        AND (payment_mode = 'CASH' OR NULLIF(payment_reference, '') IS NOT NULL))
  ),
  CHECK (
    (arrived_at IS NULL AND NOT id_verified)
    OR (arrived_at IS NOT NULL AND NULLIF(guest_address, '') IS NOT NULL AND id_verified)
  )
);

COMMIT;
