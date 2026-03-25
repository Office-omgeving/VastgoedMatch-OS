ALTER TABLE public.partner_products
ADD COLUMN IF NOT EXISTS webhook_config JSONB NOT NULL DEFAULT '{}'::jsonb;
