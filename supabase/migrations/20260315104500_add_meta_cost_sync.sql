CREATE TABLE public.meta_ad_integrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL DEFAULT 'primary',
  ad_account_id TEXT NOT NULL,
  access_token TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  last_sync_at TIMESTAMPTZ,
  last_sync_status TEXT NOT NULL DEFAULT 'idle' CHECK (last_sync_status IN ('idle', 'success', 'failed')),
  last_sync_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (name)
);

ALTER TABLE public.meta_ad_integrations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage Meta ad integrations" ON public.meta_ad_integrations
  FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()));

CREATE POLICY "Finance can manage Meta ad integrations" ON public.meta_ad_integrations
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'finance'::public.app_role));

CREATE TRIGGER update_meta_ad_integrations_updated_at
BEFORE UPDATE ON public.meta_ad_integrations
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.meta_campaign_spend (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  meta_integration_id UUID NOT NULL REFERENCES public.meta_ad_integrations(id) ON DELETE CASCADE,
  lead_source_id UUID NOT NULL REFERENCES public.lead_sources(id) ON DELETE CASCADE,
  campaign_id TEXT NOT NULL,
  campaign_name TEXT,
  product public.product_type NOT NULL,
  spend_date DATE NOT NULL,
  spend_cents INTEGER NOT NULL DEFAULT 0,
  currency TEXT,
  synced_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (meta_integration_id, lead_source_id, campaign_id, spend_date)
);

ALTER TABLE public.meta_campaign_spend ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage Meta campaign spend" ON public.meta_campaign_spend
  FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()));

CREATE POLICY "Finance can manage Meta campaign spend" ON public.meta_campaign_spend
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'finance'::public.app_role));

CREATE INDEX meta_campaign_spend_spend_date_idx ON public.meta_campaign_spend(spend_date);
CREATE INDEX meta_campaign_spend_product_idx ON public.meta_campaign_spend(product);
CREATE INDEX meta_campaign_spend_lead_source_id_idx ON public.meta_campaign_spend(lead_source_id);

CREATE TRIGGER update_meta_campaign_spend_updated_at
BEFORE UPDATE ON public.meta_campaign_spend
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
