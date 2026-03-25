ALTER TABLE public.credit_settings
  ADD COLUMN test_mode_enabled BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN test_mode_enabled_at TIMESTAMPTZ,
  ADD COLUMN test_mode_enabled_by UUID REFERENCES auth.users(id);
