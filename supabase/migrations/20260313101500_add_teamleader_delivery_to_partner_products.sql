ALTER TABLE public.partner_products
  ADD COLUMN teamleader_config JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.delivery_logs
  DROP CONSTRAINT IF EXISTS delivery_logs_channel_check;

ALTER TABLE public.delivery_logs
  ADD CONSTRAINT delivery_logs_channel_check
  CHECK (channel IN ('webhook', 'email', 'teamleader'));
