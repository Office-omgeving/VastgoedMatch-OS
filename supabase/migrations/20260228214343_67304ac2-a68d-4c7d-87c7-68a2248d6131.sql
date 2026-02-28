
-- Activity logs table for audit trail
CREATE TABLE public.activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid,
  details jsonb DEFAULT '{}'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view activity logs"
ON public.activity_logs FOR SELECT
TO authenticated
USING (is_admin(auth.uid()));

CREATE POLICY "System can insert activity logs"
ON public.activity_logs FOR INSERT
TO authenticated
WITH CHECK (true);

CREATE INDEX idx_activity_logs_created_at ON public.activity_logs (created_at DESC);
CREATE INDEX idx_activity_logs_entity ON public.activity_logs (entity_type, entity_id);

-- Trigger function for automatic logging
CREATE OR REPLACE FUNCTION public.log_activity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    INSERT INTO activity_logs (action, entity_type, entity_id, details)
    VALUES (TG_OP, TG_TABLE_NAME, OLD.id, to_jsonb(OLD));
    RETURN OLD;
  ELSE
    INSERT INTO activity_logs (action, entity_type, entity_id, details)
    VALUES (TG_OP, TG_TABLE_NAME, NEW.id, jsonb_build_object('new', to_jsonb(NEW), 'old', CASE WHEN TG_OP = 'UPDATE' THEN to_jsonb(OLD) ELSE NULL END));
    RETURN NEW;
  END IF;
END;
$$;

-- Attach triggers to critical tables
CREATE TRIGGER log_leads_activity AFTER INSERT OR UPDATE OR DELETE ON public.leads FOR EACH ROW EXECUTE FUNCTION log_activity();
CREATE TRIGGER log_partners_activity AFTER INSERT OR UPDATE OR DELETE ON public.partners FOR EACH ROW EXECUTE FUNCTION log_activity();
CREATE TRIGGER log_distributions_activity AFTER INSERT OR UPDATE OR DELETE ON public.distributions FOR EACH ROW EXECUTE FUNCTION log_activity();
CREATE TRIGGER log_credit_requests_activity AFTER INSERT OR UPDATE OR DELETE ON public.credit_requests FOR EACH ROW EXECUTE FUNCTION log_activity();
