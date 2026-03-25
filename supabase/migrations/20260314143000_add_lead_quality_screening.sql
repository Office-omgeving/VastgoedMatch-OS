ALTER TABLE public.leads
  ADD COLUMN quality_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (quality_status IN ('pending', 'passed', 'review', 'failed')),
  ADD COLUMN quality_score INTEGER NOT NULL DEFAULT 0
    CHECK (quality_score >= 0 AND quality_score <= 100),
  ADD COLUMN quality_checked_at TIMESTAMPTZ,
  ADD COLUMN quality_block_distribution BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN quality_summary TEXT,
  ADD COLUMN quality_phone_line_status TEXT,
  ADD COLUMN quality_phone_line_type TEXT,
  ADD COLUMN quality_phone_active BOOLEAN,
  ADD COLUMN quality_manual_override BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN quality_manual_override_note TEXT,
  ADD COLUMN quality_manual_override_at TIMESTAMPTZ,
  ADD COLUMN quality_manual_override_by UUID;

CREATE INDEX leads_quality_status_idx ON public.leads(quality_status);
CREATE INDEX leads_quality_block_distribution_idx ON public.leads(quality_block_distribution);

CREATE TABLE public.lead_quality_checks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id UUID REFERENCES public.leads(id) ON DELETE CASCADE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  triggered_by UUID,
  trigger_source TEXT NOT NULL DEFAULT 'manual'
    CHECK (trigger_source IN ('receive_lead', 'distribute_lead', 'manual', 'override')),
  status TEXT NOT NULL
    CHECK (status IN ('pending', 'passed', 'review', 'failed')),
  score INTEGER NOT NULL DEFAULT 0
    CHECK (score >= 0 AND score <= 100),
  block_distribution BOOLEAN NOT NULL DEFAULT false,
  summary TEXT,
  name_score INTEGER NOT NULL DEFAULT 0
    CHECK (name_score >= 0 AND name_score <= 100),
  email_score INTEGER NOT NULL DEFAULT 0
    CHECK (email_score >= 0 AND email_score <= 100),
  phone_score INTEGER NOT NULL DEFAULT 0
    CHECK (phone_score >= 0 AND phone_score <= 100),
  name_result TEXT NOT NULL DEFAULT 'unknown',
  email_result TEXT NOT NULL DEFAULT 'unknown',
  phone_result TEXT NOT NULL DEFAULT 'unknown',
  phone_normalized TEXT,
  phone_e164 TEXT,
  phone_format_valid BOOLEAN NOT NULL DEFAULT false,
  phone_line_type TEXT,
  phone_line_status TEXT,
  phone_active BOOLEAN,
  twilio_lookup_success BOOLEAN NOT NULL DEFAULT false,
  twilio_request_id TEXT,
  twilio_error_message TEXT,
  twilio_response JSONB NOT NULL DEFAULT '{}'::jsonb,
  manual_override_applied BOOLEAN NOT NULL DEFAULT false,
  manual_override_note TEXT
);

ALTER TABLE public.lead_quality_checks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage lead quality checks" ON public.lead_quality_checks
  FOR ALL TO authenticated USING (public.is_admin(auth.uid()));

CREATE INDEX lead_quality_checks_lead_created_idx
  ON public.lead_quality_checks(lead_id, created_at DESC);
