
-- Add user_id to partners so partners can log in
ALTER TABLE public.partners ADD COLUMN user_id uuid REFERENCES auth.users(id);
CREATE UNIQUE INDEX idx_partners_user_id ON public.partners(user_id) WHERE user_id IS NOT NULL;

-- Credit request reasons enum
CREATE TYPE public.credit_reason AS ENUM (
  'geen_koopintentie',
  'project_meer_dan_1_jaar',
  'niet_aan_lijn_gekregen',
  'dubbele_lead'
);

-- Credit request status enum
CREATE TYPE public.credit_status AS ENUM ('pending', 'approved', 'rejected');

-- Credit requests table
CREATE TABLE public.credit_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  distribution_id uuid NOT NULL REFERENCES public.distributions(id) ON DELETE CASCADE,
  partner_id uuid NOT NULL REFERENCES public.partners(id) ON DELETE CASCADE,
  reason public.credit_reason NOT NULL,
  notes text,
  status public.credit_status NOT NULL DEFAULT 'pending',
  reviewed_at timestamptz,
  reviewed_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.credit_requests ENABLE ROW LEVEL SECURITY;

-- Partners can view their own credit requests
CREATE POLICY "Partners can view own credit requests"
  ON public.credit_requests FOR SELECT
  USING (
    partner_id IN (SELECT id FROM public.partners WHERE user_id = auth.uid())
    OR is_admin(auth.uid())
  );

-- Partners can create credit requests for their own distributions
CREATE POLICY "Partners can create credit requests"
  ON public.credit_requests FOR INSERT
  WITH CHECK (
    partner_id IN (SELECT id FROM public.partners WHERE user_id = auth.uid())
  );

-- Only admins can update (approve/reject)
CREATE POLICY "Admins can update credit requests"
  ON public.credit_requests FOR UPDATE
  USING (is_admin(auth.uid()));

-- Admins can delete
CREATE POLICY "Admins can delete credit requests"
  ON public.credit_requests FOR DELETE
  USING (is_admin(auth.uid()));

-- Partners can view their own distributions
CREATE POLICY "Partners can view own distributions"
  ON public.distributions FOR SELECT
  USING (
    partner_id IN (SELECT id FROM public.partners WHERE user_id = auth.uid())
    OR is_admin(auth.uid())
  );

-- Partners can view leads linked to their distributions
CREATE POLICY "Partners can view own leads"
  ON public.leads FOR SELECT
  USING (
    id IN (
      SELECT lead_id FROM public.distributions
      WHERE partner_id IN (SELECT p.id FROM public.partners p WHERE p.user_id = auth.uid())
    )
    OR is_admin(auth.uid())
  );

-- One credit request per distribution
CREATE UNIQUE INDEX idx_credit_requests_distribution ON public.credit_requests(distribution_id);
