CREATE POLICY "Partners can view own partner products"
  ON public.partner_products FOR SELECT
  USING (
    partner_id IN (SELECT id FROM public.partners WHERE user_id = auth.uid())
    OR public.is_admin(auth.uid())
  );

CREATE POLICY "Partners can update own partner products"
  ON public.partner_products FOR UPDATE
  USING (
    partner_id IN (SELECT id FROM public.partners WHERE user_id = auth.uid())
    OR public.is_admin(auth.uid())
  )
  WITH CHECK (
    partner_id IN (SELECT id FROM public.partners WHERE user_id = auth.uid())
    OR public.is_admin(auth.uid())
  );
