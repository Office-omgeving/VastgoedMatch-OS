
-- Add per-sector settings to partner_products
ALTER TABLE public.partner_products
  ADD COLUMN distribution_type public.distribution_type NOT NULL DEFAULT 'shared',
  ADD COLUMN lead_price_cents integer NOT NULL DEFAULT 0,
  ADD COLUMN max_leads_per_day integer,
  ADD COLUMN max_leads_per_month integer,
  ADD COLUMN priority_score integer NOT NULL DEFAULT 50,
  ADD COLUMN webhook_url text;
