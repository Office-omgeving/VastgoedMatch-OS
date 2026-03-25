ALTER TABLE public.partner_products
ADD COLUMN email_template_config JSONB NOT NULL DEFAULT '{}'::jsonb;
