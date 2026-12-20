-- Run as the database owner after the PMS schema migrations.
-- Create the runtime LOGIN separately and grant it kohinoor_pms_runtime.
BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kohinoor_pms_runtime') THEN
    CREATE ROLE kohinoor_pms_runtime NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO kohinoor_pms_runtime;
GRANT SELECT (id, name, email, phone, password, role), UPDATE (password, role)
  ON public.users TO kohinoor_pms_runtime;
GRANT SELECT ON public.rooms, public.booking_holds TO kohinoor_pms_runtime;
-- PostgreSQL row locks require an UPDATE privilege. PMS locks room categories for allocation.
GRANT UPDATE (price) ON public.rooms TO kohinoor_pms_runtime;
GRANT SELECT, INSERT, UPDATE ON public.bookings TO kohinoor_pms_runtime;
GRANT SELECT, UPDATE (status, updated_at) ON public.contact_inquiries TO kohinoor_pms_runtime;
GRANT SELECT, INSERT, UPDATE ON public.admin_room_settings, public.pms_walk_in_details,
  public.pms_guest_kyc, public.pms_housekeeping_status, public.pms_enquiries,
  public.pms_banquet_events, public.pms_billing_settings, public.pms_invoice_sequences
  TO kohinoor_pms_runtime;
GRANT SELECT, INSERT ON public.pms_final_invoices TO kohinoor_pms_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.blocked_dates, public.room_outages,
  public.pms_bill_extra_charges, public.pms_bill_recipients, public.pms_booking_payments,
  public.pms_auth_user, public.pms_auth_session, public.pms_auth_account,
  public.pms_auth_verification, public.pms_auth_attempts TO kohinoor_pms_runtime;

DO $$
BEGIN
  IF to_regclass('public.pms_notifications') IS NOT NULL THEN
    GRANT SELECT ON public.pms_notifications TO kohinoor_pms_runtime;
    GRANT SELECT, INSERT ON public.pms_notification_reads TO kohinoor_pms_runtime;
  END IF;
END
$$;

COMMIT;
