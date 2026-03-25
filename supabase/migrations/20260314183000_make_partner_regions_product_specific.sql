-- Make partner regions product-specific while preserving existing behavior
ALTER TABLE public.partner_regions
  ADD COLUMN product public.product_type;

INSERT INTO public.partner_regions (partner_id, product, postcode_prefix, is_blacklisted, created_at)
SELECT
  pr.partner_id,
  pp.product,
  pr.postcode_prefix,
  pr.is_blacklisted,
  pr.created_at
FROM public.partner_regions pr
JOIN public.partner_products pp
  ON pp.partner_id = pr.partner_id
WHERE pr.product IS NULL;

DELETE FROM public.partner_regions pr
WHERE pr.product IS NULL
  AND EXISTS (
    SELECT 1
    FROM public.partner_products pp
    WHERE pp.partner_id = pr.partner_id
  );

CREATE INDEX IF NOT EXISTS partner_regions_partner_product_postcode_idx
  ON public.partner_regions (partner_id, product, postcode_prefix);
