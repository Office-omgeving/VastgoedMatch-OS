CREATE TABLE public.lead_sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  platform TEXT NOT NULL DEFAULT 'custom',
  ingest_key TEXT NOT NULL UNIQUE DEFAULT ('src_' || replace(gen_random_uuid()::text, '-', '')),
  api_key TEXT NOT NULL UNIQUE DEFAULT ('gfl_' || replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  default_product public.product_type,
  default_campaign_source TEXT,
  default_consent_source TEXT,
  default_consent_text TEXT,
  default_max_distributions INTEGER NOT NULL DEFAULT 3 CHECK (default_max_distributions BETWEEN 1 AND 10),
  capture_raw_payload BOOLEAN NOT NULL DEFAULT true,
  forward_lead_enabled BOOLEAN NOT NULL DEFAULT false,
  forward_webhook_url TEXT,
  forward_auth_header TEXT,
  forward_auth_token TEXT,
  forward_include_tracking BOOLEAN NOT NULL DEFAULT true,
  forward_include_raw_payload BOOLEAN NOT NULL DEFAULT false,
  notes TEXT,
  extra_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.lead_sources ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage lead sources" ON public.lead_sources
  FOR ALL TO authenticated USING (public.is_admin(auth.uid()));

ALTER TABLE public.leads
  ADD COLUMN lead_source_id UUID REFERENCES public.lead_sources(id) ON DELETE SET NULL,
  ADD COLUMN external_lead_id TEXT,
  ADD COLUMN tracking_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN source_payload JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX leads_lead_source_id_idx ON public.leads(lead_source_id);
CREATE INDEX leads_external_lead_id_idx ON public.leads(external_lead_id);

CREATE TABLE public.lead_source_forward_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_source_id UUID REFERENCES public.lead_sources(id) ON DELETE CASCADE NOT NULL,
  lead_id UUID REFERENCES public.leads(id) ON DELETE CASCADE NOT NULL,
  target_url TEXT,
  status TEXT NOT NULL CHECK (status IN ('success', 'failed', 'skipped')),
  status_code INTEGER,
  response_body TEXT,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.lead_source_forward_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage lead source forward logs" ON public.lead_source_forward_logs
  FOR ALL TO authenticated USING (public.is_admin(auth.uid()));

CREATE TRIGGER update_lead_sources_updated_at
BEFORE UPDATE ON public.lead_sources
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
