CREATE TABLE public.partner_contacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id UUID NOT NULL REFERENCES public.partners(id) ON DELETE CASCADE,
  name TEXT,
  email TEXT,
  phone TEXT,
  is_primary BOOLEAN NOT NULL DEFAULT false,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT partner_contacts_has_value CHECK (
    COALESCE(NULLIF(BTRIM(name), ''), NULLIF(BTRIM(email), ''), NULLIF(BTRIM(phone), '')) IS NOT NULL
  )
);

CREATE INDEX idx_partner_contacts_partner_id ON public.partner_contacts(partner_id, sort_order);
CREATE UNIQUE INDEX idx_partner_contacts_primary_per_partner
  ON public.partner_contacts(partner_id)
  WHERE is_primary = true;

ALTER TABLE public.partner_contacts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage partner contacts"
  ON public.partner_contacts
  FOR ALL
  TO authenticated
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));

CREATE POLICY "Partners can view own contacts"
  ON public.partner_contacts
  FOR SELECT
  TO authenticated
  USING (
    partner_id IN (SELECT id FROM public.partners WHERE user_id = auth.uid())
  );

CREATE TRIGGER update_partner_contacts_updated_at
  BEFORE UPDATE ON public.partner_contacts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

INSERT INTO public.partner_contacts (partner_id, name, email, phone, is_primary, sort_order)
SELECT
  id,
  NULLIF(BTRIM(contact_name), ''),
  NULLIF(BTRIM(contact_email), ''),
  NULLIF(BTRIM(contact_phone), ''),
  true,
  0
FROM public.partners
WHERE COALESCE(NULLIF(BTRIM(contact_name), ''), NULLIF(BTRIM(contact_email), ''), NULLIF(BTRIM(contact_phone), '')) IS NOT NULL;

CREATE OR REPLACE FUNCTION public.replace_partner_contacts(_partner_id UUID, _contacts JSONB DEFAULT '[]'::JSONB)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _contact JSONB;
  _index INTEGER := 0;
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Only admins can manage partner contacts';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.partners WHERE id = _partner_id) THEN
    RAISE EXCEPTION 'Partner not found';
  END IF;

  DELETE FROM public.partner_contacts WHERE partner_id = _partner_id;

  IF _contacts IS NULL OR jsonb_typeof(_contacts) <> 'array' THEN
    RETURN;
  END IF;

  FOR _contact IN SELECT value FROM jsonb_array_elements(_contacts)
  LOOP
    IF COALESCE(
      NULLIF(BTRIM(_contact ->> 'name'), ''),
      NULLIF(BTRIM(_contact ->> 'email'), ''),
      NULLIF(BTRIM(_contact ->> 'phone'), '')
    ) IS NULL THEN
      CONTINUE;
    END IF;

    INSERT INTO public.partner_contacts (
      partner_id,
      name,
      email,
      phone,
      is_primary,
      sort_order
    )
    VALUES (
      _partner_id,
      NULLIF(BTRIM(_contact ->> 'name'), ''),
      NULLIF(BTRIM(_contact ->> 'email'), ''),
      NULLIF(BTRIM(_contact ->> 'phone'), ''),
      _index = 0,
      _index
    );

    _index := _index + 1;
  END LOOP;
END;
$$;

GRANT EXECUTE ON FUNCTION public.replace_partner_contacts(UUID, JSONB) TO authenticated;
