
-- Add GDPR consent fields to leads table
ALTER TABLE public.leads
  ADD COLUMN consent_given boolean NOT NULL DEFAULT false,
  ADD COLUMN consent_source text,
  ADD COLUMN consent_text text,
  ADD COLUMN consent_at timestamp with time zone,
  ADD COLUMN consent_ip text,
  ADD COLUMN legal_basis text DEFAULT 'explicit_consent';

-- Add comment for documentation
COMMENT ON COLUMN public.leads.consent_given IS 'Whether the lead gave explicit GDPR consent';
COMMENT ON COLUMN public.leads.consent_source IS 'Where consent was captured (e.g. webform, phone, csv)';
COMMENT ON COLUMN public.leads.consent_text IS 'Exact consent text the lead agreed to';
COMMENT ON COLUMN public.leads.consent_at IS 'Timestamp when consent was given';
COMMENT ON COLUMN public.leads.consent_ip IS 'IP address at time of consent (for proof)';
COMMENT ON COLUMN public.leads.legal_basis IS 'Legal basis: explicit_consent, legitimate_interest, contract';
