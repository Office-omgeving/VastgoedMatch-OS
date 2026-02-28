
-- Add CRM API key to partners table
ALTER TABLE public.partners
ADD COLUMN crm_api_key uuid DEFAULT gen_random_uuid();

-- Make it unique
CREATE UNIQUE INDEX idx_partners_crm_api_key ON public.partners(crm_api_key);
