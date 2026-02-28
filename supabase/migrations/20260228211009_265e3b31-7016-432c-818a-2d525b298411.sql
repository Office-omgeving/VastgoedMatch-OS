
-- Delivery logs to track webhook/email delivery attempts per distribution
CREATE TABLE public.delivery_logs (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  distribution_id uuid NOT NULL REFERENCES public.distributions(id) ON DELETE CASCADE,
  channel text NOT NULL CHECK (channel IN ('webhook', 'email')),
  status text NOT NULL CHECK (status IN ('success', 'failed')),
  status_code integer,
  error_message text,
  target_url text,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Index for fast lookup by distribution
CREATE INDEX idx_delivery_logs_distribution ON public.delivery_logs(distribution_id);

-- RLS
ALTER TABLE public.delivery_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage delivery logs"
ON public.delivery_logs
FOR ALL
USING (is_admin(auth.uid()));

CREATE POLICY "Partners can view own delivery logs"
ON public.delivery_logs
FOR SELECT
USING (
  distribution_id IN (
    SELECT id FROM distributions WHERE partner_id IN (
      SELECT id FROM partners WHERE user_id = auth.uid()
    )
  )
  OR is_admin(auth.uid())
);
