BEGIN;

CREATE TABLE IF NOT EXISTS public.pms_notifications (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  booking_id text NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('WEBSITE_BOOKING', 'CANCELLATION', 'UPI_PENDING')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pms_notifications_booking_idx ON public.pms_notifications (booking_id, kind);

CREATE TABLE IF NOT EXISTS public.pms_notification_reads (
  notification_id bigint NOT NULL REFERENCES public.pms_notifications(id) ON DELETE CASCADE,
  staff_id text NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  PRIMARY KEY (notification_id, staff_id)
);
CREATE INDEX IF NOT EXISTS pms_notification_reads_staff_idx ON public.pms_notification_reads (staff_id);

CREATE OR REPLACE FUNCTION public.pms_capture_booking_notification()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status = 'CONFIRMED' AND COALESCE(NEW.source, 'DIRECT') IN ('DIRECT', 'WEBSITE') THEN
      INSERT INTO public.pms_notifications (booking_id, kind) VALUES (NEW.id, 'WEBSITE_BOOKING');
    END IF;
    IF NEW.status = 'CONFIRMED' AND NEW.payment_method = 'UPI' AND NEW.payment_status = 'PENDING' THEN
      INSERT INTO public.pms_notifications (booking_id, kind) VALUES (NEW.id, 'UPI_PENDING');
    END IF;
  ELSE
    IF NEW.status = 'CANCELLED' AND OLD.status IS DISTINCT FROM 'CANCELLED' THEN
      INSERT INTO public.pms_notifications (booking_id, kind) VALUES (NEW.id, 'CANCELLATION');
    END IF;
    IF NEW.status = 'CONFIRMED' AND NEW.payment_method = 'UPI' AND NEW.payment_status = 'PENDING'
       AND (OLD.status, OLD.payment_method, OLD.payment_status)
           IS DISTINCT FROM (NEW.status, NEW.payment_method, NEW.payment_status) THEN
      INSERT INTO public.pms_notifications (booking_id, kind) VALUES (NEW.id, 'UPI_PENDING');
    END IF;
  END IF;
  RETURN NEW;
END
$$;

REVOKE ALL ON FUNCTION public.pms_capture_booking_notification() FROM PUBLIC;
DROP TRIGGER IF EXISTS pms_booking_notification_trigger ON public.bookings;
CREATE TRIGGER pms_booking_notification_trigger
AFTER INSERT OR UPDATE OF status, payment_method, payment_status ON public.bookings
FOR EACH ROW EXECUTE FUNCTION public.pms_capture_booking_notification();

INSERT INTO public.pms_notifications (booking_id, kind, created_at)
SELECT b.id, initial.kind, COALESCE(b.created_at, now())
FROM public.bookings b
CROSS JOIN LATERAL (
  SELECT 'WEBSITE_BOOKING' WHERE COALESCE(b.source, 'DIRECT') IN ('DIRECT', 'WEBSITE')
    AND b.created_at >= now() - interval '7 days'
  UNION ALL
  SELECT 'UPI_PENDING' WHERE b.payment_method = 'UPI' AND b.payment_status = 'PENDING'
) AS initial(kind)
WHERE b.status = 'CONFIRMED'
  AND NOT EXISTS (
    SELECT 1 FROM public.pms_notifications n
    WHERE n.booking_id = b.id AND n.kind = initial.kind
  )
ORDER BY b.created_at NULLS FIRST;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'kohinoor_pms_runtime') THEN
    GRANT SELECT ON public.pms_notifications TO kohinoor_pms_runtime;
    GRANT SELECT, INSERT ON public.pms_notification_reads TO kohinoor_pms_runtime;
  END IF;
END
$$;

COMMIT;
