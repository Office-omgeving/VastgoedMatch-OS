
-- Step 1: Rename the old enum
ALTER TYPE public.product_type RENAME TO product_type_old;

-- Step 2: Create new enum with the correct sectors
CREATE TYPE public.product_type AS ENUM (
  'thuisbatterijen_zonnepanelen',
  'gevelwerken',
  'dakwerken',
  'ramen_en_deuren',
  'vochtbestrijding',
  'vastgoed'
);

-- Step 3: Alter columns to use the new enum
ALTER TABLE public.leads
  ALTER COLUMN product TYPE public.product_type
  USING CASE product::text
    WHEN 'zonnepanelen' THEN 'thuisbatterijen_zonnepanelen'::public.product_type
    WHEN 'batterij' THEN 'thuisbatterijen_zonnepanelen'::public.product_type
    WHEN 'warmtepomp' THEN 'gevelwerken'::public.product_type
    WHEN 'isolatie' THEN 'gevelwerken'::public.product_type
    WHEN 'laadpaal' THEN 'dakwerken'::public.product_type
    WHEN 'hybride_warmtepomp' THEN 'thuisbatterijen_zonnepanelen'::public.product_type
    ELSE 'thuisbatterijen_zonnepanelen'::public.product_type
  END;

ALTER TABLE public.partner_products
  ALTER COLUMN product TYPE public.product_type
  USING CASE product::text
    WHEN 'zonnepanelen' THEN 'thuisbatterijen_zonnepanelen'::public.product_type
    WHEN 'batterij' THEN 'thuisbatterijen_zonnepanelen'::public.product_type
    WHEN 'warmtepomp' THEN 'gevelwerken'::public.product_type
    WHEN 'isolatie' THEN 'gevelwerken'::public.product_type
    WHEN 'laadpaal' THEN 'dakwerken'::public.product_type
    WHEN 'hybride_warmtepomp' THEN 'thuisbatterijen_zonnepanelen'::public.product_type
    ELSE 'thuisbatterijen_zonnepanelen'::public.product_type
  END;

-- Step 4: Drop old enum
DROP TYPE public.product_type_old;
