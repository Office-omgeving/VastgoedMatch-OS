ALTER TABLE vastgoedmatch_os.partner_website_screening_matches
  ADD COLUMN IF NOT EXISTS evidence_capture_status TEXT NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS evidence_full_page_path TEXT,
  ADD COLUMN IF NOT EXISTS evidence_focus_path TEXT,
  ADD COLUMN IF NOT EXISTS evidence_captured_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS evidence_capture_error TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'partner_website_screening_matches_evidence_capture_status_check'
  ) THEN
    ALTER TABLE vastgoedmatch_os.partner_website_screening_matches
      ADD CONSTRAINT partner_website_screening_matches_evidence_capture_status_check
      CHECK (evidence_capture_status IN ('pending', 'capturing', 'captured', 'failed'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_partner_website_screening_matches_evidence_status
  ON vastgoedmatch_os.partner_website_screening_matches(evidence_capture_status, created_at DESC);

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'vastgoedmatch-os-screening-evidence',
  'vastgoedmatch-os-screening-evidence',
  false,
  5242880,
  ARRAY['image/png']
)
ON CONFLICT (id) DO UPDATE
SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND policyname = 'Admins can view screening evidence objects'
  ) THEN
    CREATE POLICY "Admins can view screening evidence objects"
      ON storage.objects
      FOR SELECT
      TO authenticated
      USING (
        bucket_id = 'vastgoedmatch-os-screening-evidence'
        AND public.is_admin(auth.uid())
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND policyname = 'Admins can manage screening evidence objects'
  ) THEN
    CREATE POLICY "Admins can manage screening evidence objects"
      ON storage.objects
      FOR ALL
      TO authenticated
      USING (
        bucket_id = 'vastgoedmatch-os-screening-evidence'
        AND public.is_admin(auth.uid())
      )
      WITH CHECK (
        bucket_id = 'vastgoedmatch-os-screening-evidence'
        AND public.is_admin(auth.uid())
      );
  END IF;
END $$;
