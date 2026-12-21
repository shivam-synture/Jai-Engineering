-- 0008_worker_excel_fields_and_photo.sql
-- Adds remaining worker & bank details fields from WORKERS DETAILS..xlsx
-- (Photo, Permanent Address, Emergency Contact Name, Shoes/Shirt/Pant sizes,
--  Education, Work Experience, and Bank Account Type Saving/Current)
-- plus the `worker-photos` Supabase Storage bucket.

ALTER TABLE public.workers
  ADD COLUMN IF NOT EXISTS photo_url TEXT,
  ADD COLUMN IF NOT EXISTS permanent_address TEXT,
  ADD COLUMN IF NOT EXISTS emergency_contact_name VARCHAR(80),
  ADD COLUMN IF NOT EXISTS shoes_size VARCHAR(32),
  ADD COLUMN IF NOT EXISTS shirt_size VARCHAR(32),
  ADD COLUMN IF NOT EXISTS pant_size VARCHAR(32),
  ADD COLUMN IF NOT EXISTS education VARCHAR(120),
  ADD COLUMN IF NOT EXISTS work_experience VARCHAR(160);

ALTER TABLE public.worker_bank_details
  ADD COLUMN IF NOT EXISTS account_type VARCHAR(20) NOT NULL DEFAULT 'SAVING';

-- Create public bucket for worker profile photos
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'worker-photos',
  'worker-photos',
  TRUE,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Storage RLS policies for worker-photos
DO $$ BEGIN
  CREATE POLICY "public_read_worker_photos"
    ON storage.objects FOR SELECT
    USING (bucket_id = 'worker-photos');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY "staff_upload_worker_photos"
    ON storage.objects FOR INSERT TO authenticated
    WITH CHECK (
      bucket_id = 'worker-photos'
      AND (SELECT internal.current_app_role()) IN ('ADMIN', 'SUPERVISOR', 'ACCOUNTS')
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY "staff_update_worker_photos"
    ON storage.objects FOR UPDATE TO authenticated
    USING (
      bucket_id = 'worker-photos'
      AND (SELECT internal.current_app_role()) IN ('ADMIN', 'SUPERVISOR', 'ACCOUNTS')
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY "staff_delete_worker_photos"
    ON storage.objects FOR DELETE TO authenticated
    USING (
      bucket_id = 'worker-photos'
      AND (SELECT internal.current_app_role()) IN ('ADMIN', 'SUPERVISOR', 'ACCOUNTS')
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
