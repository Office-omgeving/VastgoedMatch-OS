CREATE OR REPLACE FUNCTION public.is_initial_setup_open()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COUNT(*) = 0 FROM public.user_roles;
$$;

GRANT EXECUTE ON FUNCTION public.is_initial_setup_open() TO anon, authenticated;
