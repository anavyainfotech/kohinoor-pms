BEGIN;

CREATE TABLE IF NOT EXISTS public.pms_booking_payments (
  id uuid PRIMARY KEY,
  booking_id text NOT NULL REFERENCES public.bookings(id) ON DELETE RESTRICT,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  mode text CHECK (mode IN ('CASH', 'UPI', 'CARD')),
  reference text,
  opening_balance boolean NOT NULL DEFAULT false,
  recorded_by text NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT NOW(),
  CHECK (opening_balance OR (mode IS NOT NULL AND (mode = 'CASH' OR NULLIF(reference, '') IS NOT NULL)))
);

ALTER TABLE public.pms_booking_payments
  ADD COLUMN IF NOT EXISTS refund_of uuid REFERENCES public.pms_booking_payments(id) ON DELETE RESTRICT;

CREATE UNIQUE INDEX IF NOT EXISTS pms_booking_payments_refund_idx
  ON public.pms_booking_payments (refund_of) WHERE refund_of IS NOT NULL;

ALTER TABLE public.pms_booking_payments
  DROP CONSTRAINT IF EXISTS pms_booking_payments_refund_check,
  ADD CONSTRAINT pms_booking_payments_refund_check CHECK (refund_of IS NULL OR (NOT opening_balance AND refund_of <> id));

CREATE INDEX IF NOT EXISTS pms_booking_payments_booking_idx
  ON public.pms_booking_payments (booking_id, recorded_at, id);

CREATE UNIQUE INDEX IF NOT EXISTS pms_booking_payments_opening_idx
  ON public.pms_booking_payments (booking_id) WHERE opening_balance;

CREATE UNIQUE INDEX IF NOT EXISTS pms_booking_payments_upi_reference_idx
  ON public.pms_booking_payments (reference) WHERE mode = 'UPI' AND NOT opening_balance;

CREATE OR REPLACE FUNCTION public.pms_require_recorded_booking_payment()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $function$
DECLARE
  required_paise bigint := round(NEW.grand_total::numeric * 100)::bigint;
  collected_paise bigint;
BEGIN
  IF NEW.payment_method IS DISTINCT FROM 'UPI' THEN
    SELECT COALESCE((SELECT (i.snapshot->>'total')::bigint
      FROM public.pms_final_invoices i WHERE i.booking_id = NEW.id), required_paise)
      INTO required_paise;
  END IF;

  SELECT COALESCE(SUM(CASE WHEN p.refund_of IS NULL THEN p.amount_paise ELSE -p.amount_paise END), 0) INTO collected_paise
  FROM public.pms_booking_payments p WHERE p.booking_id = NEW.id;
  IF collected_paise < required_paise OR (NEW.payment_method = 'UPI' AND collected_paise <= 0) THEN
    RAISE EXCEPTION 'Record and verify the payment in Kohinoor PMS' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS pms_require_recorded_booking_payment ON public.bookings;
CREATE TRIGGER pms_require_recorded_booking_payment
  BEFORE UPDATE OF payment_status ON public.bookings
  FOR EACH ROW
  WHEN (NEW.payment_status = 'PAID' AND OLD.payment_status IS DISTINCT FROM 'PAID')
  EXECUTE FUNCTION public.pms_require_recorded_booking_payment();

COMMIT;
