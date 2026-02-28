
-- Add max credit percentage per partner-product
ALTER TABLE public.partner_products
  ADD COLUMN max_credit_percentage integer NOT NULL DEFAULT 15;
