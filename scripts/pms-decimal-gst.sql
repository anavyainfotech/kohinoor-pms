BEGIN;

-- Keep the shared website's pg number-valued booking fields compatible.
-- Billing calculations convert these amounts to integer paise.
ALTER TABLE public.bookings
  ALTER COLUMN taxes TYPE double precision USING taxes::double precision,
  ALTER COLUMN grand_total TYPE double precision USING grand_total::double precision;

ALTER TABLE public.pms_booking_payments
  ADD COLUMN IF NOT EXISTS refund_of uuid REFERENCES public.pms_booking_payments(id) ON DELETE RESTRICT;

CREATE UNIQUE INDEX IF NOT EXISTS pms_booking_payments_refund_idx
  ON public.pms_booking_payments (refund_of) WHERE refund_of IS NOT NULL;

ALTER TABLE public.pms_booking_payments
  DROP CONSTRAINT IF EXISTS pms_booking_payments_refund_check,
  ADD CONSTRAINT pms_booking_payments_refund_check CHECK (refund_of IS NULL OR (NOT opening_balance AND refund_of <> id));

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

COMMIT;
