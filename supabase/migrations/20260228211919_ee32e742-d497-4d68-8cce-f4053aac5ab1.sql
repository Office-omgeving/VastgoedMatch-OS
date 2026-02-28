
-- Global credit automation settings
CREATE TABLE public.credit_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Cross-partner validation: minimum ratio of partners that must NOT credit before auto-rejecting
  cross_partner_enabled boolean NOT NULL DEFAULT true,
  cross_partner_min_accept_ratio numeric(3,2) NOT NULL DEFAULT 0.50,
  -- Max credit % enforcement
  max_credit_enforcement boolean NOT NULL DEFAULT true,
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id)
);

ALTER TABLE public.credit_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage credit settings"
  ON public.credit_settings FOR ALL
  USING (is_admin(auth.uid()));

CREATE POLICY "Authenticated can view credit settings"
  ON public.credit_settings FOR SELECT
  TO authenticated
  USING (true);

-- Insert default settings row
INSERT INTO public.credit_settings (cross_partner_enabled, cross_partner_min_accept_ratio, max_credit_enforcement)
VALUES (true, 0.50, true);

-- Function to auto-evaluate a credit request
CREATE OR REPLACE FUNCTION public.evaluate_credit_request(_credit_request_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _cr record;
  _settings record;
  _lead_id uuid;
  _total_distributions int;
  _non_credited int;
  _partner_credit_count int;
  _partner_total_count int;
  _max_credit_pct int;
  _result text := 'pending';
BEGIN
  -- Get the credit request
  SELECT * INTO _cr FROM credit_requests WHERE id = _credit_request_id AND status = 'pending';
  IF NOT FOUND THEN RETURN 'not_found'; END IF;

  -- Get settings
  SELECT * INTO _settings FROM credit_settings LIMIT 1;

  -- Get the lead_id from the distribution
  SELECT lead_id INTO _lead_id FROM distributions WHERE id = _cr.distribution_id;

  -- 1. Max credit % enforcement
  IF _settings.max_credit_enforcement THEN
    -- Get max_credit_percentage for this partner+product combo
    SELECT pp.max_credit_percentage INTO _max_credit_pct
    FROM distributions d
    JOIN leads l ON l.id = d.lead_id
    JOIN partner_products pp ON pp.partner_id = d.partner_id AND pp.product = l.product
    WHERE d.id = _cr.distribution_id
    LIMIT 1;

    IF _max_credit_pct IS NOT NULL THEN
      -- Count approved credits vs total distributions for this partner in last 30 days
      SELECT COUNT(*) INTO _partner_total_count
      FROM distributions
      WHERE partner_id = _cr.partner_id
        AND created_at >= now() - interval '30 days';

      SELECT COUNT(*) INTO _partner_credit_count
      FROM credit_requests
      WHERE partner_id = _cr.partner_id
        AND status = 'approved'
        AND created_at >= now() - interval '30 days';

      IF _partner_total_count > 0 AND
         ((_partner_credit_count + 1)::numeric / _partner_total_count::numeric * 100) > _max_credit_pct THEN
        UPDATE credit_requests SET status = 'rejected', reviewed_at = now() WHERE id = _credit_request_id;
        RETURN 'rejected_max_credit';
      END IF;
    END IF;
  END IF;

  -- 2. Cross-partner validation
  IF _settings.cross_partner_enabled THEN
    -- How many partners got this lead?
    SELECT COUNT(*) INTO _total_distributions
    FROM distributions WHERE lead_id = _lead_id;

    -- How many of those did NOT request credit (within 5 days)?
    SELECT COUNT(*) INTO _non_credited
    FROM distributions d
    WHERE d.lead_id = _lead_id
      AND d.id != _cr.distribution_id
      AND NOT EXISTS (
        SELECT 1 FROM credit_requests cr WHERE cr.distribution_id = d.id
      );

    -- If enough partners accepted (didn't credit), auto-reject
    IF _total_distributions > 1 AND
       _non_credited::numeric / (_total_distributions - 1)::numeric >= _settings.cross_partner_min_accept_ratio THEN
      UPDATE credit_requests SET status = 'rejected', reviewed_at = now() WHERE id = _credit_request_id;
      RETURN 'rejected_cross_partner';
    END IF;
  END IF;

  RETURN 'pending';
END;
$$;

-- Trigger to auto-evaluate on insert
CREATE OR REPLACE FUNCTION public.trigger_evaluate_credit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM evaluate_credit_request(NEW.id);
  RETURN NEW;
END;
$$;

CREATE TRIGGER auto_evaluate_credit_request
  AFTER INSERT ON public.credit_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.trigger_evaluate_credit();
