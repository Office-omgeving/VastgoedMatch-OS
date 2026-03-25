ALTER TABLE public.distributions
  ADD COLUMN is_non_qualified boolean NOT NULL DEFAULT false,
  ADD COLUMN non_qualified_reason text,
  ADD COLUMN non_qualified_at timestamptz,
  ADD COLUMN non_qualified_by uuid REFERENCES auth.users(id);

CREATE INDEX idx_distributions_partner_non_qualified
  ON public.distributions (partner_id, is_non_qualified, created_at DESC);
