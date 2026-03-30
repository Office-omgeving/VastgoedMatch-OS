CREATE TABLE vastgoedmatch_os.partner_website_targets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id UUID NOT NULL REFERENCES public.partners(id) ON DELETE CASCADE,
  label TEXT,
  website_url TEXT NOT NULL,
  sitemap_url TEXT,
  notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  last_run_at TIMESTAMPTZ,
  last_run_status TEXT,
  last_run_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT partner_website_targets_last_run_status_check CHECK (
    last_run_status IS NULL OR last_run_status IN ('pending', 'running', 'completed', 'failed')
  )
);

CREATE INDEX idx_partner_website_targets_partner_id
  ON vastgoedmatch_os.partner_website_targets(partner_id, is_active);

CREATE UNIQUE INDEX idx_partner_website_targets_partner_url
  ON vastgoedmatch_os.partner_website_targets(partner_id, website_url);

CREATE TABLE vastgoedmatch_os.partner_website_screening_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  target_id UUID NOT NULL REFERENCES vastgoedmatch_os.partner_website_targets(id) ON DELETE CASCADE,
  partner_id UUID NOT NULL REFERENCES public.partners(id) ON DELETE CASCADE,
  triggered_by UUID,
  status TEXT NOT NULL DEFAULT 'pending',
  lead_count INTEGER NOT NULL DEFAULT 0,
  scanned_url_count INTEGER NOT NULL DEFAULT 0,
  scanned_page_count INTEGER NOT NULL DEFAULT 0,
  match_count INTEGER NOT NULL DEFAULT 0,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT partner_website_screening_runs_status_check CHECK (
    status IN ('pending', 'running', 'completed', 'failed')
  )
);

CREATE INDEX idx_partner_website_screening_runs_target_created
  ON vastgoedmatch_os.partner_website_screening_runs(target_id, created_at DESC);

CREATE INDEX idx_partner_website_screening_runs_partner_created
  ON vastgoedmatch_os.partner_website_screening_runs(partner_id, created_at DESC);

CREATE TABLE vastgoedmatch_os.partner_website_screening_matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id UUID NOT NULL REFERENCES vastgoedmatch_os.partner_website_screening_runs(id) ON DELETE CASCADE,
  target_id UUID NOT NULL REFERENCES vastgoedmatch_os.partner_website_targets(id) ON DELETE CASCADE,
  partner_id UUID NOT NULL REFERENCES public.partners(id) ON DELETE CASCADE,
  lead_id UUID NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  matched_url TEXT NOT NULL,
  matched_title TEXT,
  matched_excerpt TEXT,
  matched_address TEXT NOT NULL,
  match_score INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT partner_website_screening_matches_score_check CHECK (match_score >= 0)
);

CREATE INDEX idx_partner_website_screening_matches_partner_created
  ON vastgoedmatch_os.partner_website_screening_matches(partner_id, created_at DESC);

CREATE INDEX idx_partner_website_screening_matches_lead_created
  ON vastgoedmatch_os.partner_website_screening_matches(lead_id, created_at DESC);

CREATE UNIQUE INDEX idx_partner_website_screening_matches_run_lead_url
  ON vastgoedmatch_os.partner_website_screening_matches(run_id, lead_id, matched_url);

ALTER TABLE vastgoedmatch_os.partner_website_targets ENABLE ROW LEVEL SECURITY;
ALTER TABLE vastgoedmatch_os.partner_website_screening_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE vastgoedmatch_os.partner_website_screening_matches ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage partner website targets"
  ON vastgoedmatch_os.partner_website_targets
  FOR ALL
  TO authenticated
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));

CREATE POLICY "Admins can manage partner website screening runs"
  ON vastgoedmatch_os.partner_website_screening_runs
  FOR ALL
  TO authenticated
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));

CREATE POLICY "Admins can manage partner website screening matches"
  ON vastgoedmatch_os.partner_website_screening_matches
  FOR ALL
  TO authenticated
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));

CREATE TRIGGER update_partner_website_targets_updated_at
  BEFORE UPDATE ON vastgoedmatch_os.partner_website_targets
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
