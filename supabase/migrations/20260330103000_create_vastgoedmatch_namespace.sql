CREATE SCHEMA IF NOT EXISTS vastgoedmatch_os;

COMMENT ON SCHEMA vastgoedmatch_os IS
  'Dedicated schema for VASTGOEDMATCH OS on its own Supabase project. Keep new app-specific database objects here instead of public.';

GRANT USAGE ON SCHEMA vastgoedmatch_os TO anon, authenticated, service_role;
