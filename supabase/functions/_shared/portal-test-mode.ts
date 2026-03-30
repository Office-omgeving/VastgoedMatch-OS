import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { APP_RECORD_NAMESPACE } from "../../../src/lib/supabase-namespace.ts";

export type PortalTestMode = {
  enabled: boolean;
  enabledAt: string | null;
  enabledBy: string | null;
};

export async function getPortalTestMode(supabase: ReturnType<typeof createClient>): Promise<PortalTestMode> {
  const { data, error } = await supabase
    .from("credit_settings")
    .select("test_mode_enabled, test_mode_enabled_at, test_mode_enabled_by")
    .eq("app_namespace", APP_RECORD_NAMESPACE)
    .limit(1)
    .maybeSingle();

  if (error) throw error;

  return {
    enabled: data?.test_mode_enabled === true,
    enabledAt: typeof data?.test_mode_enabled_at === "string" ? data.test_mode_enabled_at : null,
    enabledBy: typeof data?.test_mode_enabled_by === "string" ? data.test_mode_enabled_by : null,
  };
}
