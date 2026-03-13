-- Backfill prices that were previously entered as whole euros but stored as cents.
-- Example: "40" was saved as 40 cents instead of 4000 cents.
UPDATE public.partner_products
SET lead_price_cents = lead_price_cents * 100
WHERE lead_price_cents BETWEEN 1 AND 999;

UPDATE public.distributions
SET price_cents = price_cents * 100
WHERE price_cents BETWEEN 1 AND 999;
