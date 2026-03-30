import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { usePartnerRole } from "@/hooks/usePartnerRole";
import { toast } from "@/hooks/use-toast";
import { APP_RECORD_NAMESPACE, withAppNamespace } from "@/lib/supabase-namespace";

const MISSING_TEST_MODE_COLUMNS = [
  "test_mode_enabled",
  "test_mode_enabled_at",
  "test_mode_enabled_by",
];

function isMissingTestModeSchemaError(message: string | undefined) {
  if (!message) return false;
  return MISSING_TEST_MODE_COLUMNS.some((column) => message.includes(column));
}

export function usePortalTestMode() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { isAdmin, loading: roleLoading } = usePartnerRole();

  const { data: settings, error: settingsError, isLoading: settingsLoading } = useQuery({
    queryKey: ["portal-test-mode"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("credit_settings")
        .select("id, test_mode_enabled, test_mode_enabled_at, test_mode_enabled_by")
        .eq("app_namespace", APP_RECORD_NAMESPACE)
        .limit(1)
        .maybeSingle();

      if (error) throw error;

      if (data) return data;

      const { data: inserted, error: insertError } = await supabase
        .from("credit_settings")
        .insert(withAppNamespace({
          cross_partner_enabled: true,
          cross_partner_min_accept_ratio: 0.5,
          max_credit_enforcement: true,
          test_mode_enabled: false,
          test_mode_enabled_at: null,
          test_mode_enabled_by: null,
          updated_by: user?.id ?? null,
        }))
        .select("id, test_mode_enabled, test_mode_enabled_at, test_mode_enabled_by")
        .single();

      if (insertError) throw insertError;
      return inserted;
    },
    enabled: !!user,
  });

  const toggleMutation = useMutation({
    mutationFn: async (enabled: boolean) => {
      if (!settings) {
        if (isMissingTestModeSchemaError(settingsError?.message)) {
          throw new Error("Testmodus staat nog niet in de database. Voer eerst de nieuwe Supabase migratie uit.");
        }
        throw new Error("Testmodus instellingen niet gevonden");
      }

      const updates = {
        test_mode_enabled: enabled,
        test_mode_enabled_at: enabled ? new Date().toISOString() : null,
        test_mode_enabled_by: enabled ? user?.id ?? null : null,
        updated_by: user?.id ?? null,
      };

      const { error } = await supabase
        .from("credit_settings")
        .update(updates)
        .eq("id", settings.id)
        .eq("app_namespace", APP_RECORD_NAMESPACE);

      if (error) throw error;
    },
    onSuccess: (_, enabled) => {
      queryClient.invalidateQueries({ queryKey: ["portal-test-mode"] });
      queryClient.invalidateQueries({ queryKey: ["credit-settings"] });
      toast({
        title: enabled ? "Testmodus geactiveerd" : "Testmodus uitgeschakeld",
        description: enabled
          ? "Nieuwe leads komen binnen, maar worden niet doorgestuurd naar klanten."
          : "Nieuwe leads worden weer normaal doorgestuurd.",
      });
    },
    onError: (error) => {
      toast({
        title: "Testmodus bijwerken mislukt",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  return {
    isAdmin,
    isLoading: settingsLoading || roleLoading,
    isToggling: toggleMutation.isPending,
    settingsError,
    settings,
    testModeEnabled: settings?.test_mode_enabled === true,
    testModeEnabledAt: settings?.test_mode_enabled_at ?? null,
    testModeUnavailable: isMissingTestModeSchemaError(settingsError?.message) || (!settingsLoading && !settings),
    toggleTestMode: (enabled: boolean) => toggleMutation.mutate(enabled),
  };
}
