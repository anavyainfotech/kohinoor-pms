ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS pms_guest_directory_hidden boolean NOT NULL DEFAULT false;
