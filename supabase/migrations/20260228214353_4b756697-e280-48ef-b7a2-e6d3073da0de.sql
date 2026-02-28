
-- Fix the permissive INSERT policy - only allow inserts from the trigger (security definer)
-- Drop the overly permissive policy
DROP POLICY "System can insert activity logs" ON public.activity_logs;

-- No INSERT policy needed since the trigger function uses SECURITY DEFINER
-- which bypasses RLS. Direct inserts from clients won't work.
