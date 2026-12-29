ALTER TABLE public.pms_walk_in_details
  ADD COLUMN IF NOT EXISTS manual_walk_in boolean NOT NULL DEFAULT false;
