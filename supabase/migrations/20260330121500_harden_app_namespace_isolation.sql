INSERT INTO public.credit_settings (
  app_namespace,
  cross_partner_enabled,
  cross_partner_min_accept_ratio,
  max_credit_enforcement
)
SELECT
  'vastgoedmatch_os',
  true,
  0.50,
  true
WHERE NOT EXISTS (
  SELECT 1
  FROM public.credit_settings
  WHERE app_namespace = 'vastgoedmatch_os'
);

ALTER TABLE public.ad_spend
  DROP CONSTRAINT IF EXISTS ad_spend_platform_product_period_start_period_end_key;

CREATE UNIQUE INDEX IF NOT EXISTS ad_spend_app_namespace_period_key
  ON public.ad_spend (app_namespace, platform, product, period_start, period_end);

CREATE OR REPLACE FUNCTION public.log_activity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _app_namespace public.shared_app_namespace;
BEGIN
  _app_namespace := COALESCE(
    (to_jsonb(NEW) ->> 'app_namespace')::public.shared_app_namespace,
    (to_jsonb(OLD) ->> 'app_namespace')::public.shared_app_namespace,
    'testaannemer'::public.shared_app_namespace
  );

  IF TG_OP = 'DELETE' THEN
    INSERT INTO activity_logs (action, entity_type, entity_id, details, app_namespace)
    VALUES (TG_OP, TG_TABLE_NAME, OLD.id, to_jsonb(OLD), _app_namespace);
    RETURN OLD;
  ELSE
    INSERT INTO activity_logs (action, entity_type, entity_id, details, app_namespace)
    VALUES (
      TG_OP,
      TG_TABLE_NAME,
      NEW.id,
      jsonb_build_object('new', to_jsonb(NEW), 'old', CASE WHEN TG_OP = 'UPDATE' THEN to_jsonb(OLD) ELSE NULL END),
      _app_namespace
    );
    RETURN NEW;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_failed_delivery()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _admin record;
  _partner_name text;
  _lead_name text;
BEGIN
  IF NEW.delivery_status = 'failed' AND (OLD.delivery_status IS NULL OR OLD.delivery_status != 'failed') THEN
    SELECT p.name INTO _partner_name FROM partners p WHERE p.id = NEW.partner_id;
    SELECT l.name INTO _lead_name FROM leads l WHERE l.id = NEW.lead_id;

    FOR _admin IN
      SELECT ur.user_id FROM user_roles ur WHERE ur.role IN ('super_admin', 'account_manager')
    LOOP
      INSERT INTO notifications (user_id, type, title, message, entity_type, entity_id, app_namespace)
      VALUES (
        _admin.user_id,
        'delivery_failed',
        'Levering mislukt',
        'Levering aan ' || COALESCE(_partner_name, 'onbekend') || ' voor lead "' || COALESCE(_lead_name, 'onbekend') || '" is mislukt.',
        'distribution',
        NEW.id,
        NEW.app_namespace
      );
    END LOOP;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_high_credit_ratio()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _admin record;
  _partner_name text;
  _total_dist int;
  _approved_credits int;
  _ratio numeric;
BEGIN
  IF NEW.status = 'approved' AND (OLD.status IS NULL OR OLD.status != 'approved') THEN
    SELECT COUNT(*) INTO _total_dist
    FROM distributions
    WHERE partner_id = NEW.partner_id
      AND app_namespace = NEW.app_namespace
      AND created_at >= now() - interval '30 days';

    SELECT COUNT(*) INTO _approved_credits
    FROM credit_requests
    WHERE partner_id = NEW.partner_id
      AND app_namespace = NEW.app_namespace
      AND status = 'approved'
      AND created_at >= now() - interval '30 days';

    IF _total_dist > 0 THEN
      _ratio := (_approved_credits::numeric / _total_dist::numeric) * 100;

      IF _ratio > 15 THEN
        SELECT p.name INTO _partner_name FROM partners p WHERE p.id = NEW.partner_id;

        FOR _admin IN
          SELECT ur.user_id FROM user_roles ur WHERE ur.role IN ('super_admin', 'account_manager')
        LOOP
          INSERT INTO notifications (user_id, type, title, message, entity_type, entity_id, app_namespace)
          VALUES (
            _admin.user_id,
            'high_credit_ratio',
            'Hoge credit-ratio waarschuwing',
            'Partner "' || COALESCE(_partner_name, 'onbekend') || '" heeft een credit-ratio van ' || round(_ratio, 1) || '% over de afgelopen 30 dagen.',
            'partner',
            NEW.partner_id,
            NEW.app_namespace
          );
        END LOOP;
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.evaluate_credit_request(_credit_request_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _cr record;
  _lead_id uuid;
  _total_distributions int;
  _non_credited int;
  _partner_credit_count int;
  _partner_total_count int;
  _max_credit_pct int;
  _app_namespace public.shared_app_namespace;
  _cross_partner_enabled boolean;
  _cross_partner_min_accept_ratio numeric(3,2);
  _max_credit_enforcement boolean;
BEGIN
  SELECT * INTO _cr
  FROM credit_requests
  WHERE id = _credit_request_id
    AND status = 'pending';

  IF NOT FOUND THEN
    RETURN 'not_found';
  END IF;

  _app_namespace := _cr.app_namespace;

  SELECT
    cross_partner_enabled,
    cross_partner_min_accept_ratio,
    max_credit_enforcement
  INTO
    _cross_partner_enabled,
    _cross_partner_min_accept_ratio,
    _max_credit_enforcement
  FROM credit_settings
  WHERE app_namespace = _app_namespace
  ORDER BY updated_at DESC NULLS LAST
  LIMIT 1;

  IF NOT FOUND THEN
    _cross_partner_enabled := true;
    _cross_partner_min_accept_ratio := 0.50;
    _max_credit_enforcement := true;
  END IF;

  SELECT lead_id INTO _lead_id
  FROM distributions
  WHERE id = _cr.distribution_id
    AND app_namespace = _app_namespace;

  IF _max_credit_enforcement THEN
    SELECT pp.max_credit_percentage INTO _max_credit_pct
    FROM distributions d
    JOIN leads l
      ON l.id = d.lead_id
     AND l.app_namespace = _app_namespace
    JOIN partner_products pp
      ON pp.partner_id = d.partner_id
     AND pp.product = l.product
    WHERE d.id = _cr.distribution_id
      AND d.app_namespace = _app_namespace
    LIMIT 1;

    IF _max_credit_pct IS NOT NULL THEN
      SELECT COUNT(*) INTO _partner_total_count
      FROM distributions
      WHERE partner_id = _cr.partner_id
        AND app_namespace = _app_namespace
        AND created_at >= now() - interval '30 days';

      SELECT COUNT(*) INTO _partner_credit_count
      FROM credit_requests
      WHERE partner_id = _cr.partner_id
        AND app_namespace = _app_namespace
        AND status = 'approved'
        AND created_at >= now() - interval '30 days';

      IF _partner_total_count > 0
         AND ((_partner_credit_count + 1)::numeric / _partner_total_count::numeric * 100) > _max_credit_pct THEN
        UPDATE credit_requests
        SET status = 'rejected',
            reviewed_at = now(),
            review_notes = 'Automatisch afgewezen: maximaal credit percentage (' || _max_credit_pct || '%) is bereikt. Huidige ratio: ' || round((_partner_credit_count::numeric / _partner_total_count::numeric * 100)::numeric, 1) || '% over de afgelopen 30 dagen.'
        WHERE id = _credit_request_id;
        RETURN 'rejected_max_credit';
      END IF;
    END IF;
  END IF;

  IF _cross_partner_enabled THEN
    SELECT COUNT(*) INTO _total_distributions
    FROM distributions
    WHERE lead_id = _lead_id
      AND app_namespace = _app_namespace;

    SELECT COUNT(*) INTO _non_credited
    FROM distributions d
    WHERE d.lead_id = _lead_id
      AND d.app_namespace = _app_namespace
      AND d.id != _cr.distribution_id
      AND NOT EXISTS (
        SELECT 1
        FROM credit_requests cr
        WHERE cr.distribution_id = d.id
          AND cr.app_namespace = _app_namespace
      );

    IF _total_distributions > 1
       AND _non_credited::numeric / (_total_distributions - 1)::numeric >= _cross_partner_min_accept_ratio THEN
      UPDATE credit_requests
      SET status = 'rejected',
          reviewed_at = now(),
          review_notes = 'Automatisch afgewezen: ' || _non_credited || ' van ' || (_total_distributions - 1) || ' andere partner(s) hebben deze lead wel geaccepteerd (niet gecrediteerd). Minimale acceptatie-ratio: ' || round((_cross_partner_min_accept_ratio * 100)::numeric, 0) || '%.'
      WHERE id = _credit_request_id;
      RETURN 'rejected_cross_partner';
    END IF;
  END IF;

  RETURN 'pending';
END;
$$;
