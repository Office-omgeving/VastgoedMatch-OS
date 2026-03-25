ALTER TABLE public.partners
  ADD COLUMN teamleader_connection_config JSONB NOT NULL DEFAULT '{}'::jsonb;

WITH ranked_configs AS (
  SELECT DISTINCT ON (pp.partner_id)
    pp.partner_id,
    jsonb_strip_nulls(
      jsonb_build_object(
        'access_token', pp.teamleader_config->>'access_token',
        'account_email', pp.teamleader_config->>'account_email',
        'account_name', pp.teamleader_config->>'account_name',
        'account_uuid', pp.teamleader_config->>'account_uuid',
        'client_id', pp.teamleader_config->>'client_id',
        'client_secret', pp.teamleader_config->>'client_secret',
        'connected_at', pp.teamleader_config->>'connected_at',
        'oauth_state', pp.teamleader_config->>'oauth_state',
        'oauth_state_created_at', pp.teamleader_config->>'oauth_state_created_at',
        'refresh_token', pp.teamleader_config->>'refresh_token',
        'token_expires_at', pp.teamleader_config->>'token_expires_at',
        'user_uuid', pp.teamleader_config->>'user_uuid'
      )
    ) AS connection_config
  FROM public.partner_products pp
  WHERE pp.teamleader_config <> '{}'::jsonb
  ORDER BY
    pp.partner_id,
    CASE WHEN COALESCE(pp.teamleader_config->>'access_token', '') <> '' THEN 0 ELSE 1 END,
    CASE WHEN COALESCE(pp.teamleader_config->>'client_id', '') <> '' THEN 0 ELSE 1 END,
    pp.created_at DESC
)
UPDATE public.partners p
SET teamleader_connection_config = ranked_configs.connection_config
FROM ranked_configs
WHERE p.id = ranked_configs.partner_id
  AND ranked_configs.connection_config <> '{}'::jsonb;

CREATE POLICY "Partners can update own Teamleader connection on partner"
  ON public.partners
  FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());
