GRANT USAGE ON SCHEMA vastgoedmatch_os TO authenticated, service_role;

GRANT SELECT, INSERT, UPDATE, DELETE
  ON ALL TABLES IN SCHEMA vastgoedmatch_os
  TO authenticated, service_role;

GRANT USAGE, SELECT
  ON ALL SEQUENCES IN SCHEMA vastgoedmatch_os
  TO authenticated, service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA vastgoedmatch_os
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated, service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA vastgoedmatch_os
  GRANT USAGE, SELECT ON SEQUENCES TO authenticated, service_role;
