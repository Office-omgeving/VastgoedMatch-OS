
CREATE TABLE public.ad_spend (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  platform TEXT NOT NULL DEFAULT 'meta',
  product product_type NOT NULL,
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  spend_cents INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE (platform, product, period_start, period_end)
);

ALTER TABLE public.ad_spend ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage ad spend" ON public.ad_spend
  FOR ALL TO authenticated
  USING (is_admin(auth.uid()));

CREATE POLICY "Finance can manage ad spend" ON public.ad_spend
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'finance'::app_role));
