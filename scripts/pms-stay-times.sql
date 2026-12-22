ALTER TABLE public.pms_walk_in_details
  ADD COLUMN IF NOT EXISTS check_in_time time(0) CHECK (check_in_time < TIME '24:00'),
  ADD COLUMN IF NOT EXISTS check_out_time time(0) CHECK (check_out_time < TIME '24:00');
