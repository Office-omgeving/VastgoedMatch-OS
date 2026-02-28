-- Add review_notes column for storing rejection/approval reason
ALTER TABLE public.credit_requests ADD COLUMN review_notes text;

-- Update evaluate_credit_request to store rejection reasons
CREATE OR REPLACE FUNCTION public.evaluate_credit_request(_credit_request_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
  SELECT * INTO _cr FROM credit_requests WHERE id = _credit_request_id AND status = 'pending';
  IF NOT FOUND THEN RETURN 'not_found'; END IF;

  SELECT * INTO _settings FROM credit_settings LIMIT 1;

  SELECT lead_id INTO _lead_id FROM distributions WHERE id = _cr.distribution_id;

  -- 1. Max credit % enforcement
  IF _settings.max_credit_enforcement THEN
    SELECT pp.max_credit_percentage INTO _max_credit_pct
    FROM distributions d
    JOIN leads l ON l.id = d.lead_id
    JOIN partner_products pp ON pp.partner_id = d.partner_id AND pp.product = l.product
    WHERE d.id = _cr.distribution_id
    LIMIT 1;

    IF _max_credit_pct IS NOT NULL THEN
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
        UPDATE credit_requests 
        SET status = 'rejected', 
            reviewed_at = now(),
            review_notes = 'Automatisch afgewezen: maximaal credit percentage (' || _max_credit_pct || '%) is bereikt. Huidige ratio: ' || round((_partner_credit_count::numeric / _partner_total_count::numeric * 100)::numeric, 1) || '% over de afgelopen 30 dagen.'
        WHERE id = _credit_request_id;
        RETURN 'rejected_max_credit';
      END IF;
    END IF;
  END IF;

  -- 2. Cross-partner validation
  IF _settings.cross_partner_enabled THEN
    SELECT COUNT(*) INTO _total_distributions
    FROM distributions WHERE lead_id = _lead_id;

    SELECT COUNT(*) INTO _non_credited
    FROM distributions d
    WHERE d.lead_id = _lead_id
      AND d.id != _cr.distribution_id
      AND NOT EXISTS (
        SELECT 1 FROM credit_requests cr WHERE cr.distribution_id = d.id
      );

    IF _total_distributions > 1 AND
       _non_credited::numeric / (_total_distributions - 1)::numeric >= _settings.cross_partner_min_accept_ratio THEN
      UPDATE credit_requests 
      SET status = 'rejected', 
          reviewed_at = now(),
          review_notes = 'Automatisch afgewezen: ' || _non_credited || ' van ' || (_total_distributions - 1) || ' andere partner(s) hebben deze lead wel geaccepteerd (niet gecrediteerd). Minimale acceptatie-ratio: ' || round((_settings.cross_partner_min_accept_ratio * 100)::numeric, 0) || '%.'
      WHERE id = _credit_request_id;
      RETURN 'rejected_cross_partner';
    END IF;
  END IF;

  RETURN 'pending';
END;
$function$;