
-- Notifications table
CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  type text NOT NULL,
  title text NOT NULL,
  message text NOT NULL,
  entity_type text,
  entity_id uuid,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own notifications"
  ON public.notifications FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "Users can update own notifications"
  ON public.notifications FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid());

-- System can insert notifications (via triggers with SECURITY DEFINER)
CREATE POLICY "System can insert notifications"
  ON public.notifications FOR INSERT
  TO authenticated
  WITH CHECK (is_admin(auth.uid()));

-- Enable realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;

-- Trigger function: notify admins on failed delivery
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
      INSERT INTO notifications (user_id, type, title, message, entity_type, entity_id)
      VALUES (
        _admin.user_id,
        'delivery_failed',
        'Levering mislukt',
        'Levering aan ' || COALESCE(_partner_name, 'onbekend') || ' voor lead "' || COALESCE(_lead_name, 'onbekend') || '" is mislukt.',
        'distribution',
        NEW.id
      );
    END LOOP;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_notify_failed_delivery
  AFTER INSERT OR UPDATE ON public.distributions
  FOR EACH ROW
  EXECUTE FUNCTION notify_failed_delivery();

-- Trigger function: notify admins when partner credit ratio exceeds 15%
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
    WHERE partner_id = NEW.partner_id AND created_at >= now() - interval '30 days';

    SELECT COUNT(*) INTO _approved_credits
    FROM credit_requests
    WHERE partner_id = NEW.partner_id AND status = 'approved' AND created_at >= now() - interval '30 days';

    IF _total_dist > 0 THEN
      _ratio := (_approved_credits::numeric / _total_dist::numeric) * 100;
      
      IF _ratio > 15 THEN
        SELECT p.name INTO _partner_name FROM partners p WHERE p.id = NEW.partner_id;
        
        FOR _admin IN 
          SELECT ur.user_id FROM user_roles ur WHERE ur.role IN ('super_admin', 'account_manager')
        LOOP
          INSERT INTO notifications (user_id, type, title, message, entity_type, entity_id)
          VALUES (
            _admin.user_id,
            'high_credit_ratio',
            'Hoge credit-ratio waarschuwing',
            'Partner "' || COALESCE(_partner_name, 'onbekend') || '" heeft een credit-ratio van ' || round(_ratio, 1) || '% over de afgelopen 30 dagen.',
            'partner',
            NEW.partner_id
          );
        END LOOP;
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_notify_high_credit_ratio
  AFTER INSERT OR UPDATE ON public.credit_requests
  FOR EACH ROW
  EXECUTE FUNCTION notify_high_credit_ratio();
