CREATE TABLE public.partner_onboarding_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL REFERENCES public.partners(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '30 days'),
  revoked_at timestamptz,
  created_by uuid
);

CREATE INDEX idx_partner_onboarding_links_partner_id
  ON public.partner_onboarding_links(partner_id);

ALTER TABLE public.partner_onboarding_links ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage partner onboarding links"
  ON public.partner_onboarding_links
  FOR ALL
  TO authenticated
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));
