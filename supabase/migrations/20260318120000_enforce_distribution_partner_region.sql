CREATE OR REPLACE FUNCTION public.distribution_matches_partner_region(_lead_id uuid, _partner_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  WITH lead_row AS (
    SELECT
      left(regexp_replace(upper(trim(l.postcode)), '\s+', '', 'g'), 4) AS postcode4,
      l.product
    FROM public.leads l
    WHERE l.id = _lead_id
  ),
  matching_regions AS (
    SELECT pr.is_blacklisted
    FROM public.partner_regions pr
    JOIN lead_row lr ON true
    WHERE pr.partner_id = _partner_id
      AND (pr.product IS NULL OR pr.product = lr.product)
      AND lr.postcode4 LIKE pr.postcode_prefix || '%'
  )
  SELECT
    COALESCE(bool_or(NOT is_blacklisted), false)
    AND NOT COALESCE(bool_or(is_blacklisted), false)
  FROM matching_regions;
$$;

CREATE OR REPLACE FUNCTION public.enforce_distribution_partner_region()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NOT public.distribution_matches_partner_region(NEW.lead_id, NEW.partner_id) THEN
    RAISE EXCEPTION
      USING
        ERRCODE = '23514',
        MESSAGE = 'distribution partner does not cover lead postcode for this product';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_distribution_partner_region ON public.distributions;

CREATE TRIGGER enforce_distribution_partner_region
  BEFORE INSERT OR UPDATE OF lead_id, partner_id
  ON public.distributions
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_distribution_partner_region();
