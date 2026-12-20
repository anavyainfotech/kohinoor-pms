BEGIN;
ALTER TABLE public.pms_guest_kyc DROP CONSTRAINT IF EXISTS pms_guest_kyc_id_type_check;
ALTER TABLE public.pms_guest_kyc ADD CONSTRAINT pms_guest_kyc_id_type_check
  CHECK (id_type IN ('AADHAAR', 'PAN', 'PASSPORT', 'DRIVING_LICENCE', 'VOTER_ID'));
COMMIT;
