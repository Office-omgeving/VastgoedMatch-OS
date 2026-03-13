ALTER TABLE public.leads
  ADD COLUMN first_name TEXT,
  ADD COLUMN last_name TEXT;

UPDATE public.leads
SET
  first_name = CASE
    WHEN first_name IS NULL AND name IS NOT NULL AND position(' ' in trim(name)) > 0
      THEN split_part(trim(name), ' ', 1)
    WHEN first_name IS NULL
      THEN NULLIF(trim(name), '')
    ELSE first_name
  END,
  last_name = CASE
    WHEN last_name IS NULL AND name IS NOT NULL AND position(' ' in trim(name)) > 0
      THEN NULLIF(trim(substr(trim(name), position(' ' in trim(name)) + 1)), '')
    ELSE last_name
  END;
