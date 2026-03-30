DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_type
    WHERE typname = 'shared_app_namespace'
  ) THEN
    CREATE TYPE public.shared_app_namespace AS ENUM ('testaannemer', 'vastgoedmatch_os');
  END IF;
END
$$;

ALTER TABLE public.lead_sources
  ADD COLUMN IF NOT EXISTS app_namespace public.shared_app_namespace;
UPDATE public.lead_sources
SET app_namespace = 'testaannemer'
WHERE app_namespace IS NULL;
ALTER TABLE public.lead_sources
  ALTER COLUMN app_namespace SET DEFAULT 'testaannemer',
  ALTER COLUMN app_namespace SET NOT NULL;

ALTER TABLE public.leads
  ADD COLUMN IF NOT EXISTS app_namespace public.shared_app_namespace;
UPDATE public.leads
SET app_namespace = 'testaannemer'
WHERE app_namespace IS NULL;
ALTER TABLE public.leads
  ALTER COLUMN app_namespace SET DEFAULT 'testaannemer',
  ALTER COLUMN app_namespace SET NOT NULL;

ALTER TABLE public.partners
  ADD COLUMN IF NOT EXISTS app_namespace public.shared_app_namespace;
UPDATE public.partners
SET app_namespace = 'testaannemer'
WHERE app_namespace IS NULL;
ALTER TABLE public.partners
  ALTER COLUMN app_namespace SET DEFAULT 'testaannemer',
  ALTER COLUMN app_namespace SET NOT NULL;

ALTER TABLE public.distributions
  ADD COLUMN IF NOT EXISTS app_namespace public.shared_app_namespace;
UPDATE public.distributions
SET app_namespace = 'testaannemer'
WHERE app_namespace IS NULL;
ALTER TABLE public.distributions
  ALTER COLUMN app_namespace SET DEFAULT 'testaannemer',
  ALTER COLUMN app_namespace SET NOT NULL;

ALTER TABLE public.delivery_logs
  ADD COLUMN IF NOT EXISTS app_namespace public.shared_app_namespace;
UPDATE public.delivery_logs
SET app_namespace = 'testaannemer'
WHERE app_namespace IS NULL;
ALTER TABLE public.delivery_logs
  ALTER COLUMN app_namespace SET DEFAULT 'testaannemer',
  ALTER COLUMN app_namespace SET NOT NULL;

ALTER TABLE public.lead_quality_checks
  ADD COLUMN IF NOT EXISTS app_namespace public.shared_app_namespace;
UPDATE public.lead_quality_checks
SET app_namespace = 'testaannemer'
WHERE app_namespace IS NULL;
ALTER TABLE public.lead_quality_checks
  ALTER COLUMN app_namespace SET DEFAULT 'testaannemer',
  ALTER COLUMN app_namespace SET NOT NULL;

ALTER TABLE public.lead_source_forward_logs
  ADD COLUMN IF NOT EXISTS app_namespace public.shared_app_namespace;
UPDATE public.lead_source_forward_logs
SET app_namespace = 'testaannemer'
WHERE app_namespace IS NULL;
ALTER TABLE public.lead_source_forward_logs
  ALTER COLUMN app_namespace SET DEFAULT 'testaannemer',
  ALTER COLUMN app_namespace SET NOT NULL;

ALTER TABLE public.credit_settings
  ADD COLUMN IF NOT EXISTS app_namespace public.shared_app_namespace;
UPDATE public.credit_settings
SET app_namespace = 'testaannemer'
WHERE app_namespace IS NULL;
ALTER TABLE public.credit_settings
  ALTER COLUMN app_namespace SET DEFAULT 'testaannemer',
  ALTER COLUMN app_namespace SET NOT NULL;

ALTER TABLE public.routing_rules
  ADD COLUMN IF NOT EXISTS app_namespace public.shared_app_namespace;
UPDATE public.routing_rules
SET app_namespace = 'testaannemer'
WHERE app_namespace IS NULL;
ALTER TABLE public.routing_rules
  ALTER COLUMN app_namespace SET DEFAULT 'testaannemer',
  ALTER COLUMN app_namespace SET NOT NULL;

ALTER TABLE public.round_robin_state
  ADD COLUMN IF NOT EXISTS app_namespace public.shared_app_namespace;
UPDATE public.round_robin_state
SET app_namespace = 'testaannemer'
WHERE app_namespace IS NULL;
ALTER TABLE public.round_robin_state
  ALTER COLUMN app_namespace SET DEFAULT 'testaannemer',
  ALTER COLUMN app_namespace SET NOT NULL;

ALTER TABLE public.credit_requests
  ADD COLUMN IF NOT EXISTS app_namespace public.shared_app_namespace;
UPDATE public.credit_requests
SET app_namespace = 'testaannemer'
WHERE app_namespace IS NULL;
ALTER TABLE public.credit_requests
  ALTER COLUMN app_namespace SET DEFAULT 'testaannemer',
  ALTER COLUMN app_namespace SET NOT NULL;

ALTER TABLE public.invoices
  ADD COLUMN IF NOT EXISTS app_namespace public.shared_app_namespace;
UPDATE public.invoices
SET app_namespace = 'testaannemer'
WHERE app_namespace IS NULL;
ALTER TABLE public.invoices
  ALTER COLUMN app_namespace SET DEFAULT 'testaannemer',
  ALTER COLUMN app_namespace SET NOT NULL;

ALTER TABLE public.activity_logs
  ADD COLUMN IF NOT EXISTS app_namespace public.shared_app_namespace;
UPDATE public.activity_logs
SET app_namespace = 'testaannemer'
WHERE app_namespace IS NULL;
ALTER TABLE public.activity_logs
  ALTER COLUMN app_namespace SET DEFAULT 'testaannemer',
  ALTER COLUMN app_namespace SET NOT NULL;

ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS app_namespace public.shared_app_namespace;
UPDATE public.notifications
SET app_namespace = 'testaannemer'
WHERE app_namespace IS NULL;
ALTER TABLE public.notifications
  ALTER COLUMN app_namespace SET DEFAULT 'testaannemer',
  ALTER COLUMN app_namespace SET NOT NULL;

ALTER TABLE public.meta_ad_integrations
  ADD COLUMN IF NOT EXISTS app_namespace public.shared_app_namespace;
UPDATE public.meta_ad_integrations
SET app_namespace = 'testaannemer'
WHERE app_namespace IS NULL;
ALTER TABLE public.meta_ad_integrations
  ALTER COLUMN app_namespace SET DEFAULT 'testaannemer',
  ALTER COLUMN app_namespace SET NOT NULL;

ALTER TABLE public.meta_campaign_spend
  ADD COLUMN IF NOT EXISTS app_namespace public.shared_app_namespace;
UPDATE public.meta_campaign_spend
SET app_namespace = 'testaannemer'
WHERE app_namespace IS NULL;
ALTER TABLE public.meta_campaign_spend
  ALTER COLUMN app_namespace SET DEFAULT 'testaannemer',
  ALTER COLUMN app_namespace SET NOT NULL;

ALTER TABLE public.ad_spend
  ADD COLUMN IF NOT EXISTS app_namespace public.shared_app_namespace;
UPDATE public.ad_spend
SET app_namespace = 'testaannemer'
WHERE app_namespace IS NULL;
ALTER TABLE public.ad_spend
  ALTER COLUMN app_namespace SET DEFAULT 'testaannemer',
  ALTER COLUMN app_namespace SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_lead_sources_app_namespace ON public.lead_sources (app_namespace);
CREATE INDEX IF NOT EXISTS idx_leads_app_namespace ON public.leads (app_namespace);
CREATE INDEX IF NOT EXISTS idx_partners_app_namespace ON public.partners (app_namespace);
CREATE INDEX IF NOT EXISTS idx_distributions_app_namespace ON public.distributions (app_namespace);
CREATE INDEX IF NOT EXISTS idx_delivery_logs_app_namespace ON public.delivery_logs (app_namespace);
CREATE INDEX IF NOT EXISTS idx_lead_quality_checks_app_namespace ON public.lead_quality_checks (app_namespace);
CREATE INDEX IF NOT EXISTS idx_lead_source_forward_logs_app_namespace ON public.lead_source_forward_logs (app_namespace);
CREATE INDEX IF NOT EXISTS idx_credit_settings_app_namespace ON public.credit_settings (app_namespace);
CREATE INDEX IF NOT EXISTS idx_routing_rules_app_namespace ON public.routing_rules (app_namespace);
CREATE INDEX IF NOT EXISTS idx_round_robin_state_app_namespace ON public.round_robin_state (app_namespace);
CREATE INDEX IF NOT EXISTS idx_credit_requests_app_namespace ON public.credit_requests (app_namespace);
CREATE INDEX IF NOT EXISTS idx_invoices_app_namespace ON public.invoices (app_namespace);
CREATE INDEX IF NOT EXISTS idx_activity_logs_app_namespace ON public.activity_logs (app_namespace);
CREATE INDEX IF NOT EXISTS idx_notifications_app_namespace ON public.notifications (app_namespace);
CREATE INDEX IF NOT EXISTS idx_meta_ad_integrations_app_namespace ON public.meta_ad_integrations (app_namespace);
CREATE INDEX IF NOT EXISTS idx_meta_campaign_spend_app_namespace ON public.meta_campaign_spend (app_namespace);
CREATE INDEX IF NOT EXISTS idx_ad_spend_app_namespace ON public.ad_spend (app_namespace);
