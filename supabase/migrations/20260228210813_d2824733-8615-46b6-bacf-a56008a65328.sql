
-- Allow partners to view their own invoices
CREATE POLICY "Partners can view own invoices"
ON public.invoices
FOR SELECT
USING (
  partner_id IN (
    SELECT id FROM partners WHERE user_id = auth.uid()
  )
  OR is_admin(auth.uid())
  OR has_role(auth.uid(), 'finance'::app_role)
);
