
-- Add distribution strategy enum
CREATE TYPE public.distribution_strategy AS ENUM ('priority', 'round_robin', 'capacity_first');

-- Add strategy and cross-product dedup columns to routing_rules
ALTER TABLE public.routing_rules 
  ADD COLUMN strategy public.distribution_strategy NOT NULL DEFAULT 'priority',
  ADD COLUMN cross_product_dedup boolean NOT NULL DEFAULT false;

-- Track round-robin state: last partner assigned per product for round-robin
CREATE TABLE public.round_robin_state (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product text NOT NULL UNIQUE,
  last_partner_id uuid REFERENCES public.partners(id) ON DELETE SET NULL,
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.round_robin_state ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage round robin state"
ON public.round_robin_state FOR ALL
TO authenticated
USING (is_admin(auth.uid()));
