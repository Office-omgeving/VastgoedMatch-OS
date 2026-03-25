ALTER TABLE public.delivery_logs
  ADD COLUMN IF NOT EXISTS response_body TEXT;
