
-- Allow partners to view their own partner record
CREATE POLICY "Partners can view own partner"
  ON public.partners FOR SELECT
  USING (user_id = auth.uid());
